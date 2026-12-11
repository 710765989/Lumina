import {assertTaskCapacity} from './task-capacity.js';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {constants,createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {lstat,readdir,mkdir,readFile,writeFile,unlink,open,statfs,rmdir,copyFile} from 'node:fs/promises';
import type {LuminaDatabase} from '@lumina/storage';
import {hashFile} from './file-operations.js';
import {inside} from './media-import.js';

const locationKey='security-vault-directory',moveKey='security-vault-move',marker='.lumina-vault.json';
const generated=(name:string)=>/^[a-f0-9-]{36}\.lv[at]$/u.test(name);
type Entry={name:string;size:number;stamp:string;hash?:string;copied?:boolean;removed?:boolean};
type Move={id:string;owner:string;source:string;target:string;phase:'copy'|'cleanup';entries:Entry[]};
const stamp=(info:{size:number;mtimeMs:number;ino:number})=>`${info.size}:${info.mtimeMs}:${info.ino}`;
const exists=async(file:string)=>lstat(file).catch(error=>{if(error.code==='ENOENT')return null;throw error;});

// Only ciphertext moves. The durable journal is security state, so organization
// backup restoration preserves the current authoritative location and move plan.
export class VaultLocation{
 private root:string;private current?:{id:string;abort:AbortController;work:Promise<void>};private closed=false;private preparing=false;
 private plans=new Map<string,Move&{created:number}>();
 constructor(private db:LuminaDatabase,legacy:string,preferred:string|undefined,private notify:()=>void){
  const saved=this.read<string>(locationKey);this.root=saved??(db.prepare("SELECT 1 FROM settings WHERE key='security-vault'").get()?legacy:preferred??legacy);
  db.prepare("UPDATE tasks SET status='paused' WHERE kind='vault-move' AND status IN('running','queued')").run();
 }
 private read<T>(key:string){const row=this.db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(key) as {value:string}|undefined;return row?JSON.parse(row.value) as T:undefined;}
 private save(key:string,value:unknown){this.db.prepare('INSERT OR REPLACE INTO settings(key,value_json) VALUES(?,?)').run(key,JSON.stringify(value));}
 get directory(){return this.root;}
 get busy(){return this.preparing||Boolean(this.current);}
 get pending(){return this.read<Move>(moveKey);}
 isActive(id:string){return this.current?.id===id;}
 status(){const move=this.pending;return {locationMoving:this.busy,locationTaskId:move?.id??null,locationPending:Boolean(move),locationPhase:move?.phase??null};}
 assertMutable(){if(this.busy||this.pending)throw new Error('保险库目录迁移尚未结束，请先完成或取消迁移');}
 async validate(target:string,owner?:string,allowSource=false,legacy=false){
  if(!path.isAbsolute(target.trim()))throw new Error('请选择完整的保险库目录路径');target=path.resolve(target.trim());
  if(!allowSource&&(inside(this.root,target)||inside(target,this.root)))throw new Error('新旧保险库目录不能相同或互相包含');
  const database=(this.db.pragma('database_list') as {name:string;file:string}[]).find(row=>row.name==='main')?.file;
  if(database&&inside(target,database))throw new Error('保险库目录不能包含数据库或用户数据目录');
  const cache=this.read<string>('media-cache-directory');if(cache&&(inside(cache,target)||inside(target,cache)))throw new Error('保险库目录不能与媒体缓存目录重叠');
  for(const row of this.db.prepare('SELECT absolute_path AS path FROM library_roots').all() as {path:string}[])if(inside(row.path,target)||inside(target,row.path))throw new Error('保险库目录不能与图库目录重叠');
  for(let at=target;;at=path.dirname(at)){const info=await exists(at);if(info&&(info.isSymbolicLink()||!info.isDirectory()))throw new Error('保险库路径必须是实际文件夹，不能经过目录链接');if(path.dirname(at)===at)break;}
  const info=await exists(target);if(info){const names=await readdir(target);if(names.length){const owned=await readFile(path.join(target,marker),'utf8').then(JSON.parse).catch(()=>null);if((!legacy||owned)&&(!owner||owned?.owner!==owner)||names.some(name=>name!==marker&&!generated(name)&&!/^\.lumina-vault-copy-[a-f0-9-]{36}\.part$/u.test(name)))throw new Error('请选择空目录，或此前属于此保险库的目录');}}
  return target;
 }
 private async marker(target:string,owner:string){await mkdir(target,{recursive:true});const file=path.join(target,marker);try{await writeFile(file,JSON.stringify({kind:'lumina-vault',owner}),{flag:'wx'});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;const saved=await readFile(file,'utf8').then(JSON.parse);if(saved.owner!==owner)throw new Error('目标目录属于其他保险库');}}
 async initial(target:string,owner:string,check:()=>void=()=>{}){this.assertMutable();this.preparing=true;try{target=await this.validate(target,owner,true);check();await this.marker(target,owner);check();this.save(locationKey,target);this.root=target;}finally{this.preparing=false;}}
 async preview(target:string,owner:string){this.assertMutable();this.preparing=true;try{
  target=await this.validate(target,owner);const entries:Entry[]=[];
  for(const name of await readdir(this.root)){if(name===marker)continue;if(!generated(name))throw new Error('原保险库目录包含无法识别的文件，请先核对后再迁移');const info=await lstat(path.join(this.root,name));if(!info.isFile()||info.isSymbolicLink())throw new Error('保险库文件不是普通文件，不能迁移');entries.push({name,size:info.size,stamp:stamp(info)});}
  const token=randomUUID(),plan={id:randomUUID(),owner,source:this.root,target,phase:'copy' as const,entries,created:Date.now()};for(const [key,value] of this.plans)if(Date.now()-value.created>600000)this.plans.delete(key);this.plans.set(token,plan);
  return {token,source:plan.source,target,count:entries.length,bytes:entries.reduce((sum,row)=>sum+row.size,0)};
 }finally{this.preparing=false;}}
 async start(token:string,check:()=>void){this.assertMutable();const plan=this.plans.get(token);if(!plan||Date.now()-plan.created>600000)throw new Error('迁移预览已过期，请重新选择目录');this.preparing=true;try{
  await this.validate(plan.target,plan.owner);check();await this.marker(plan.target,plan.owner);const space=await statfs(plan.target);if(space.bavail*space.bsize<plan.entries.reduce((sum,row)=>sum+row.size,0))throw new Error('目标磁盘可用空间不足');check();
  this.plans.delete(token);this.db.transaction(()=>{assertTaskCapacity(this.db);this.save(moveKey,plan);this.ensureTask(plan);})();return this.run(plan,check);
 }finally{this.preparing=false;}}
 private ensureTask(plan:Move){
  this.db.prepare("INSERT OR IGNORE INTO tasks(id,kind,status,total,payload_json) VALUES(?,'vault-move','paused',?,?)").run(plan.id,plan.entries.length*2,JSON.stringify({options:{directory:plan.target,sourceDirectory:plan.source},info:{action:'迁移保险库',snapshotVersion:1}}));
  const insert=this.db.prepare('INSERT OR IGNORE INTO job_items(task_id,media_id,file_path,size_bytes,ordinal,output) VALUES(?,?,?,?,?,?)');plan.entries.forEach((entry,at)=>insert.run(plan.id,entry.name,path.join(plan.source,entry.name),entry.size,at,path.join(plan.target,entry.name)));
 }
 private progress(plan:Move,phase:string,percent=0){this.db.prepare("UPDATE tasks SET processed=?,payload_json=json_set(payload_json,'$.info.phase',?,'$.info.currentPercent',?,'$.info.committed',json(?)),updated_at=CURRENT_TIMESTAMP WHERE id=?").run(plan.entries.filter(row=>row.copied).length+plan.entries.filter(row=>row.removed).length,phase,Math.min(100,percent),plan.phase==='cleanup'?'true':'false',plan.id);}
 private run(plan:Move,check:()=>void){
  const abort=new AbortController();this.ensureTask(plan);this.db.prepare("UPDATE tasks SET status='running',error_message=NULL WHERE id=?").run(plan.id);this.progress(plan,plan.phase==='copy'?'复制加密文件':'清理原保险库文件');
  const operation={id:plan.id,abort,work:Promise.resolve()};this.current=operation;operation.work=this.execute(plan,abort.signal,check).finally(()=>{if(this.current===operation)this.current=undefined;if(!this.closed)this.notify();});this.notify();return {id:plan.id};
 }
 private async execute(plan:Move,signal:AbortSignal,check:()=>void){
  const guard=()=>{signal.throwIfAborted();if(this.closed)throw new Error('迁移已暂停');check();};
  try{
   await this.validate(plan.target,plan.owner,true);guard();
   if(plan.phase==='copy'){
    await this.validate(plan.source,plan.owner,true,true);guard();
    const names=await readdir(plan.source);if(names.some(name=>name!==marker&&!plan.entries.some(row=>row.name===name)))throw new Error('原目录内容已变化，请取消后重新选择目录');
    for(const entry of plan.entries){guard();const source=path.join(plan.source,entry.name),target=path.join(plan.target,entry.name),info=await lstat(source);if(!info.isFile()||info.isSymbolicLink()||stamp(info)!==entry.stamp)throw new Error('原保险库文件已变化，原目录保留');
     const hash=await hashFile(source,signal);guard();if(entry.hash&&entry.hash!==hash)throw new Error('原保险库内容已变化，原目录保留');entry.hash=hash;this.save(moveKey,plan);
     const existing=await exists(target);if(existing){if(!existing.isFile()||existing.isSymbolicLink()||existing.size!==entry.size||await hashFile(target,signal)!==hash)throw new Error('目标目录存在不同的同名文件，未覆盖');}
     else{
      const temp=path.join(plan.target,`.lumina-vault-copy-${plan.id}.part`);const stale=await exists(temp);if(stale){if(!stale.isFile()||stale.isSymbolicLink())throw new Error('迁移临时文件被占用');await unlink(temp);}let last=0,done=0;
      try{const input=createReadStream(source),output=createWriteStream(temp,{flags:'wx',mode:0o600});input.on('data',chunk=>{done+=chunk.length;if(Date.now()-last>=200){last=Date.now();this.progress(plan,'复制加密文件',Math.floor(done/Math.max(1,entry.size)*100));}});await pipeline(input,output,{signal});guard();const handle=await open(temp,'r+');try{await handle.sync();}finally{await handle.close();}this.progress(plan,'校验加密文件');if(await hashFile(temp,signal)!==hash)throw new Error('保险库副本校验失败，原目录保留');guard();
       // Exclusive link prevents overwriting a file created after validation.
       const {link}=await import('node:fs/promises');try{await link(temp,target);}catch(error){if(!['EPERM','ENOTSUP','EXDEV','EACCES'].includes((error as NodeJS.ErrnoException).code??''))throw error;await copyFile(temp,target,constants.COPYFILE_EXCL);const copied=await open(target,'r+');try{await copied.sync();}finally{await copied.close();}if(await hashFile(target,signal)!==hash)throw new Error('保险库副本校验失败，原目录保留');}await unlink(temp);
      }catch(error){await unlink(temp).catch(()=>{});throw error;}
     }
     if(stamp(await lstat(source))!==entry.stamp||await hashFile(source,signal)!==hash)throw new Error('迁移期间原文件已变化，原目录保留');guard();entry.copied=true;this.save(moveKey,plan);this.db.prepare("UPDATE job_items SET status='completed' WHERE task_id=? AND media_id=?").run(plan.id,entry.name);this.progress(plan,'校验加密文件');
    }
    guard();this.db.transaction(()=>{plan.phase='cleanup';this.save(locationKey,plan.target);this.save(moveKey,plan);})();this.root=plan.target;this.notify();
   }
   for(const entry of plan.entries){guard();if(entry.removed)continue;this.progress(plan,'清理原保险库文件');const source=path.join(plan.source,entry.name),target=path.join(plan.target,entry.name),copy=await lstat(target);if(!copy.isFile()||copy.isSymbolicLink()||!entry.hash||await hashFile(target,signal)!==entry.hash)throw new Error('新目录副本无法核验，原文件保留');guard();const info=await exists(source);if(info){if(!info.isFile()||info.isSymbolicLink()||stamp(info)!==entry.stamp||await hashFile(source,signal)!==entry.hash)throw new Error('旧目录文件已变化，已保留，请核对');guard();await unlink(source);}entry.removed=true;this.save(moveKey,plan);this.progress(plan,'清理原保险库文件');}
   const oldMarker=await readFile(path.join(plan.source,marker),'utf8').then(JSON.parse).catch(()=>null);if(oldMarker?.owner===plan.owner)await unlink(path.join(plan.source,marker)).catch(()=>{});await rmdir(plan.source).catch(()=>{});guard();this.db.prepare('DELETE FROM settings WHERE key=?').run(moveKey);this.db.prepare("UPDATE tasks SET status='completed',processed=total,error_message=NULL WHERE id=?").run(plan.id);this.notify();
  }catch(error){if(!this.closed&&this.db.open){const task=this.db.prepare('SELECT status FROM tasks WHERE id=?').get(plan.id) as {status:string};this.db.prepare('UPDATE tasks SET status=?,error_message=? WHERE id=?').run(signal.aborted?(task.status==='cancelled'?'cancelled':'paused'):'failed',signal.aborted?'迁移已暂停，当前目录和已验证副本保留':error instanceof Error?error.message:'保险库迁移未完成',plan.id);}}
 }
 async control(id:string,action:'pause'|'cancel'|'resume'|'retry',check:()=>void){
  let plan=this.pending;if(!plan||plan.id!==id)throw new Error('保险库迁移记录已不存在');
  if(action==='resume'||action==='retry'){if(this.current||this.preparing)throw new Error('保险库迁移正在处理');check();assertTaskCapacity(this.db,id);return this.run(plan,check);}
  const active=this.current;this.db.prepare('UPDATE tasks SET status=? WHERE id=?').run(action==='cancel'?'cancelled':'paused',id);active?.abort.abort();if(active)await active.work;plan=this.pending;if(!plan)return {ok:true};
  if(action==='cancel'){
   if(plan.phase==='cleanup'){this.db.prepare("UPDATE tasks SET status='paused',error_message='目录已经切换，剩余旧文件清理已暂停；请继续完成清理' WHERE id=?").run(id);}
   else{this.db.prepare('DELETE FROM settings WHERE key=?').run(moveKey);this.db.prepare("UPDATE tasks SET status='cancelled',payload_json=json_set(payload_json,'$.info.superseded',json('true')),error_message='迁移已取消，继续使用原目录；已复制的加密副本保留在目标目录，可重新选择后复用' WHERE id=?").run(id);}
  }this.notify();return {ok:true};
 }
 close(){this.closed=true;this.current?.abort.abort();}
}
