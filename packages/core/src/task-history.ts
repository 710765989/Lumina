import path from 'node:path';
import os from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open,mkdir,readdir,unlink,rmdir} from 'node:fs/promises';
import {setImmediate as yieldThread} from 'node:timers/promises';
import {appVersion,historyPolicySchema,type HistoryPolicy} from '@lumina/contracts';
import {snapshotDatabase,readOnlyDatabase,historyIndexDatabase,type LuminaDatabase} from '@lumina/storage';
import {newArchive,readJson,durableJson,digestFile,verifyFile,removeOwnedArchive,abandonArchive,absoluteDirectory} from './data-archive.js';

const format='lumina-task-history',archiveFiles=['records.jsonl','manifest.json'];
type Task=Record<string,any>&{id:string;kind:string;status:string;completed_at:string|null;updated_at:string;payload_json:string|null};
type CatalogEntry={id:string;directory:string;createdAt:string;tasks:number;items:number};
const readSetting=(db:LuminaDatabase,key:string,fallback:any)=>{const row=db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(key) as {value:string}|undefined;return row?JSON.parse(row.value):fallback;};
const writeSetting=(db:LuminaDatabase,key:string,value:unknown)=>db.prepare('INSERT OR REPLACE INTO settings(key,value_json) VALUES(?,?)').run(key,JSON.stringify(value));
const parseTime=(value:string)=>Date.parse(/Z$|[+-]\d\d:\d\d$/u.test(value)?value:value.replace(' ','T')+'Z');
export function historyFileName(template:string,now:Date){return template.replaceAll('{年月日}',now.toISOString().slice(0,10)).replaceAll('{YYYY}',String(now.getUTCFullYear())).replaceAll('{MM}',String(now.getUTCMonth()+1).padStart(2,'0')).replaceAll('{DD}',String(now.getUTCDate()).padStart(2,'0'));}
export class TaskHistory{
 private busy=false;private closed=false;private timer?:ReturnType<typeof setTimeout>;
 private reader?:{db:LuminaDatabase;token:string;directory:string;temp:string;file:string;manifest:any};
 private scratch:string;private scratchReady:Promise<void>;
 private operation?:Promise<unknown>;
 constructor(private db:LuminaDatabase,private active:(id:string)=>boolean,private notify:()=>void){
  const filename=(db.pragma('database_list') as {name:string;file:string}[]).find(row=>row.name==='main')?.file;
  this.scratch=path.join(filename?path.dirname(filename):os.tmpdir(),filename?'history-readers':'lumina-history-readers-'+randomUUID());
  this.scratchReady=this.cleanupScratch();
  void this.scratchReady.catch(()=>{});
 }
 private async cleanupScratch(){try{for(const entry of await readdir(this.scratch,{withFileTypes:true}))if(entry.isFile()&&!entry.isSymbolicLink()&&/^index-[a-f0-9-]{36}\.db(?:-journal)?$/u.test(entry.name))await unlink(path.join(this.scratch,entry.name));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}}
 settings(){const policy=historyPolicySchema.parse(readSetting(this.db,'task-history-policy',{}));return {policy,archives:readSetting(this.db,'task-history-archives',[]) as CatalogEntry[],last:readSetting(this.db,'task-history-last',null),busy:this.busy,filenamePreview:historyFileName(policy.template,new Date())};}
 configure(policy:HistoryPolicy){if(this.busy)throw new Error('任务履历正在处理中，请稍候');if(policy.archive&&policy.enabled&&!policy.directory)throw new Error('请先选择履历输出目录');if(policy.directory)absoluteDirectory(policy.directory);writeSetting(this.db,'task-history-policy',policy);this.schedule(5000);return this.settings();}
 start(){this.schedule(30000);}
 pause(){clearTimeout(this.timer);}
 private schedule(ms:number){clearTimeout(this.timer);if(this.closed)return;this.timer=setTimeout(()=>{void this.run().catch(()=>{}).finally(()=>this.schedule(60*60*1000));},ms);this.timer.unref();}
 private candidates(automatic:boolean,now:Date){
  return (this.db.prepare("SELECT * FROM tasks WHERE status IN('completed','cancelled','failed') ORDER BY completed_at,id").all() as Task[]).filter(task=>{
   if(this.active(task.id))return false;
   if(task.kind==='vault-move'&&this.db.prepare("SELECT 1 FROM settings WHERE key='security-vault-move' AND json_extract(value_json,'$.id')=?").get(task.id))return false;
   if(task.kind==='vault'&&this.db.prepare("SELECT 1 FROM vault_jobs WHERE id=? AND state<>'completed'").get(task.id))return false;
   if(!automatic)return true;
   // Legacy tasks have no provable completion time. Failed/cancelled work with
   // unfinished items can still be resumed and is never automatically removed.
   if(!task.completed_at||!Number.isFinite(parseTime(task.completed_at))||parseTime(task.completed_at)>=now.getTime()-7*86400000)return false;
   if(task.status!=='completed'&&(task.kind==='scan'||!this.db.prepare('SELECT 1 FROM job_items WHERE task_id=? LIMIT 1').get(task.id)))return false;
   return !this.db.prepare("SELECT 1 FROM job_items WHERE task_id=? AND status<>'completed' LIMIT 1").get(task.id);
  });
 }
 private async exclusive<T>(work:()=>Promise<T>){if(this.busy)throw new Error('任务履历正在处理中，请稍候');this.busy=true;const promise=work();this.operation=promise;try{return await promise;}finally{this.busy=false;this.operation=undefined;}}
 async export(directory:string){return this.exclusive(async()=>{const tasks=this.candidates(false,new Date());if(!tasks.length)throw new Error('暂无可留档的已结束任务');const entry=await this.archive(directory,historyFileName(this.settings().policy.template,new Date()),tasks);await this.retain(this.settings().policy.keep);return entry;});}
 async run(now=new Date()){
  if(this.busy)return {removed:0,busy:true};
  return this.exclusive(async()=>{
   const policy=this.settings().policy;if(!policy.enabled)return {removed:0,disabled:true};
   const tasks=this.candidates(true,now);if(!tasks.length)return {removed:0};
   try{
    const archive=policy.archive?await this.archive(policy.directory,historyFileName(policy.template,now),tasks):null;
    // Recheck after the asynchronous snapshot/write. A resumed or modified task
    // must remain in the live database even if its earlier state was archived.
    const eligible=new Set(this.candidates(true,now).map(task=>task.id));
    let removed=0;
    this.db.transaction(()=>{
     const get=this.db.prepare('SELECT * FROM tasks WHERE id=?'),remove=this.db.prepare('DELETE FROM tasks WHERE id=?');
     for(const task of tasks){const current=get.get(task.id);if(eligible.has(task.id)&&JSON.stringify(current)===JSON.stringify(task))removed+=remove.run(task.id).changes;}
    })();
    if(archive)await this.retain(policy.keep);
    writeSetting(this.db,'task-history-last',{at:now.toISOString(),removed,directory:archive?.directory??null,error:null});this.notify();return {removed,directory:archive?.directory??null};
   }catch(error){if(this.db.open){writeSetting(this.db,'task-history-last',{at:now.toISOString(),removed:0,error:error instanceof Error?error.message:String(error)});this.notify();}throw error;}
  });
 }
 private async archive(parent:string,name:string,tasks:Task[]){
  const directory=await newArchive(parent,name);let snapshot:LuminaDatabase|undefined;
  try{
   await snapshotDatabase(this.db,path.join(directory,'snapshot.db'));snapshot=readOnlyDatabase(path.join(directory,'snapshot.db'));
   const out=await open(path.join(directory,'records.jsonl'),'wx'),hash=createHash('sha256');let bytes=0,taskCount=0,itemCount=0,buffer='';
   const flush=async()=>{if(!buffer)return;hash.update(buffer);bytes+=Buffer.byteLength(buffer);await out.writeFile(buffer);buffer='';};
   const line=async(value:unknown)=>{if(this.closed)throw new Error('任务履历已停止，原记录保留');const text=JSON.stringify(value)+'\n';if(Buffer.byteLength(text)>32*1024*1024)throw new Error('单条任务记录过大，原记录保留');buffer+=text;if(buffer.length>=65536)await flush();};
   try{
    const taskQuery=snapshot.prepare('SELECT * FROM tasks WHERE id=?'),items=snapshot.prepare('SELECT * FROM job_items WHERE task_id=? ORDER BY ordinal,media_id');
    for(const candidate of tasks){const task=taskQuery.get(candidate.id) as Task|undefined;if(!task||!['completed','cancelled','failed'].includes(task.status))continue;await line({type:'task',record:task});taskCount++;for(const item of items.iterate(candidate.id)){await line({type:'item',record:item});itemCount++;}await yieldThread();}
    await flush();await out.sync();
   }finally{await out.close();snapshot.close();snapshot=undefined;await unlink(path.join(directory,'snapshot.db'));}
   const manifest={format,version:1,id:randomUUID(),createdAt:new Date().toISOString(),appVersion,tasks:taskCount,items:itemCount,files:{'records.jsonl':{bytes,sha256:hash.digest('hex')}}};
   await durableJson(path.join(directory,'manifest.json'),manifest);await this.validate(directory);
   const entry={id:manifest.id,directory,createdAt:manifest.createdAt,tasks:taskCount,items:itemCount};const catalog=this.settings().archives;catalog.unshift(entry);writeSetting(this.db,'task-history-archives',catalog);return entry;
  }catch(error){snapshot?.close();await abandonArchive(directory,[...archiveFiles,'snapshot.db']);throw error;}
 }
 private async retain(keep:number){
  const catalog=this.settings().archives,remaining=catalog.slice(0,keep);
  for(const entry of catalog.slice(keep)){try{if(!await removeOwnedArchive(entry.directory,entry.id,format,archiveFiles))remaining.push(entry);}catch{remaining.push(entry);}}
  writeSetting(this.db,'task-history-archives',remaining);
 }
 private async validate(directory:string){
  directory=absoluteDirectory(directory);const manifest=await readJson(path.join(directory,'manifest.json'));
  if(manifest.format!==format||manifest.version!==1||typeof manifest.id!=='string'||!Number.isSafeInteger(manifest.tasks)||manifest.tasks<0||!Number.isSafeInteger(manifest.items)||manifest.items<0)throw new Error('履历格式或版本不受支持');
  await verifyFile(directory,'records.jsonl',manifest.files?.['records.jsonl']??{});return manifest;
 }
 async openArchive(directory:string){return this.exclusive(async()=>{
  directory=absoluteDirectory(directory);const manifest=await this.validate(directory);await this.scratchReady;const temp=this.scratch;await mkdir(temp,{recursive:true});const file=path.join(temp,'index-'+randomUUID()+'.db'),index=historyIndexDatabase(file);
  try{
   const addTask=index.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?)'),addItem=index.prepare('INSERT INTO items VALUES(?,?,?)');let tasks=0,items=0,batch:{type:string;record:any}[]=[];
   const commit=()=>index.transaction(()=>{for(const entry of batch){const r=entry.record;if(entry.type==='task'){addTask.run(r.id,r.kind,r.status,r.completed_at??r.updated_at??'',JSON.stringify(r),JSON.stringify(r));tasks++;}else {addItem.run(r.task_id,items,JSON.stringify(r));items++;}}})();
   for await(const line of archiveLines(path.join(directory,'records.jsonl'))){
    const entry=JSON.parse(line),r=entry?.record;
    if(!r||typeof r!=='object'||entry.type==='task'&&(typeof r.id!=='string'||typeof r.kind!=='string'||!['completed','cancelled','failed'].includes(r.status))||entry.type==='item'&&(typeof r.task_id!=='string'||typeof r.media_id!=='string')||!['task','item'].includes(entry.type))throw new Error('履历记录无效');
    batch.push(entry);if(batch.length>=500){commit();batch=[];await yieldThread();}
   }
   commit();if(tasks!==manifest.tasks||items!==manifest.items||index.prepare('SELECT 1 FROM items WHERE task_id NOT IN(SELECT id FROM tasks) LIMIT 1').get())throw new Error('履历内容不完整');
   await this.validate(directory);await this.closeReader();const token=randomUUID();this.reader={db:index,token,directory,temp,file,manifest};return {token,directory,...manifest};
  }catch(error){index.close();await unlink(file).catch(()=>{});await rmdir(temp).catch(()=>{});throw error;}
 });}
 page(token:string,query:string,kind:string,status:string,limit:number,offset:number){
  const reader=this.getReader(token),where="WHERE (?='' OR instr(lower(search),lower(?))>0 OR EXISTS(SELECT 1 FROM items WHERE task_id=tasks.id AND instr(lower(record),lower(?))>0)) AND (?='' OR kind=?) AND (?='' OR status=?)",args=[query,query,query,kind,kind,status,status];
  const total=(reader.db.prepare(`SELECT COUNT(*) AS n FROM tasks ${where}`).get(...args) as {n:number}).n;
  const rows=reader.db.prepare(`SELECT record FROM tasks ${where} ORDER BY at DESC,id LIMIT ? OFFSET ?`).all(...args,limit,offset) as {record:string}[];
  return {total,items:rows.map(row=>JSON.parse(row.record)),kinds:(reader.db.prepare('SELECT DISTINCT kind FROM tasks ORDER BY kind').all() as {kind:string}[]).map(row=>row.kind)};
 }
 items(token:string,id:string,limit:number,offset:number){const reader=this.getReader(token);return {total:(reader.db.prepare('SELECT COUNT(*) AS n FROM items WHERE task_id=?').get(id) as {n:number}).n,items:(reader.db.prepare('SELECT record FROM items WHERE task_id=? ORDER BY ordinal LIMIT ? OFFSET ?').all(id,limit,offset) as {record:string}[]).map(row=>JSON.parse(row.record))};}
 private getReader(token:string){if(!this.reader||this.reader.token!==token)throw new Error('履历已关闭，请重新打开');return this.reader;}
 async closeArchive(token:string){if(this.reader?.token===token)await this.closeReader();return {ok:true};}
 private async closeReader(){const reader=this.reader;this.reader=undefined;if(!reader)return;reader.db.close();await unlink(reader.file).catch(()=>{});await rmdir(reader.temp).catch(()=>{});}
 async close(){this.closed=true;clearTimeout(this.timer);await this.scratchReady.catch(()=>{});await this.operation?.catch(()=>{});await this.closeReader();}
}
async function* archiveLines(file:string){let pending='';for await(const chunk of createReadStream(file,{encoding:'utf8'})){pending+=chunk;let next:number;while((next=pending.indexOf('\n'))>=0){const line=pending.slice(0,next);pending=pending.slice(next+1);if(line.length>32*1024*1024)throw new Error('履历记录过大');if(line)yield line;}if(pending.length>32*1024*1024)throw new Error('履历记录过大');}if(pending)throw new Error('履历文件未完整写入');}
