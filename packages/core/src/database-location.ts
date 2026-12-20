import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {copyFile,lstat,open,readdir,rename,statfs,unlink} from 'node:fs/promises';
import {checkpointDatabase,inspectDatabase,openDatabase,readOnlyDatabase,schemaVersion,type LuminaDatabase} from '@lumina/storage';
import {userErrorMessage} from '@lumina/contracts';
import {digestFile,durableJson,insideDirectory,readJson} from './data-archive.js';
import {acquireCoreLease} from './core-lease.js';
import {applyPendingRestore,databaseFilename} from './library-backup.js';

type Move={target:string;keep:boolean};
type Location={version:1;active:string;pending?:Move;result?:{ok:boolean;previous?:string;error?:string}};
const manifest=(profile:string)=>path.join(path.dirname(profile),'database-location.json');
const missing=(error:unknown)=>(error as NodeJS.ErrnoException).code==='ENOENT';
const exists=async(file:string)=>lstat(file).catch(error=>{if(!missing(error))throw error;return null;});
const validFile=(file:unknown):file is string=>typeof file==='string'&&path.isAbsolute(file)&&path.resolve(file)===file&&path.basename(file)==='lumina.db';
async function location(profile:string):Promise<Location>{
 const file=manifest(profile);
 if(!await exists(file))return {version:1,active:profile};
 try{
  const value=await readJson(file);
  if(value.version!==1||!validFile(value.active)||value.pending&&(!validFile(value.pending.target)||typeof value.pending.keep!=='boolean'))throw Error();
  return value;
 }catch{throw Error('数据迁移配置无法读取，请检查用户数据目录。');}
}
export async function activeDatabase(profile:string){
 const {active}=await location(profile);
 if(active!==profile){
  const info=await exists(active);
  if(!info?.isFile()||info.size<100)throw Error('迁移后的数据库不可用，请接入原磁盘后重试。');
 }
 return active;
}
function setting(db:LuminaDatabase,key:string){
 const row=db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(key) as {value:string}|undefined;
 return row?JSON.parse(row.value):undefined;
}
function databaseSize(db:LuminaDatabase){
 return Number(db.pragma('page_count',{simple:true}))*Number(db.pragma('page_size',{simple:true}));
}
async function checkTarget(db:LuminaDatabase,profile:string,directory:string,extra:string[]=[]){
 if(!path.isAbsolute(directory)||directory.startsWith('\\\\'))throw Error('请选择本机磁盘上的空文件夹。');
 const folder=path.resolve(directory),source=databaseFilename(db);
 const roots=(db.prepare('SELECT absolute_path AS folder FROM library_roots').all() as {folder:string}[]).map(row=>row.folder);
 const protectedPaths=[path.dirname(source),path.dirname(profile),...roots,...extra,
  setting(db,'media-cache-directory'),setting(db,'security-vault-directory'),setting(db,'lan-write-preferences')?.directory];
 if(protectedPaths.some(dir=>dir&&(insideDirectory(folder,dir)||insideDirectory(dir,folder))))throw Error('目标不能与数据库、图库、缓存、上传或保险库目录重叠。');
 for(let item=folder;;item=path.dirname(item)){
  const info=await exists(item);
  if(!info?.isDirectory()||info.isSymbolicLink())throw Error('请选择本机磁盘上的空文件夹。');
  if(path.dirname(item)===item)break;
 }
 if((await readdir(folder)).length)throw Error('目标文件夹不为空，请选择空文件夹。');
 const disk=await statfs(folder),free=disk.bavail*disk.bsize,bytes=databaseSize(db);
 if(free<bytes+16*1024*1024)throw Error('磁盘空间不足，请释放空间或更换目录后重试。');
 return {source,target:path.join(folder,'lumina.db'),bytes,free};
}

// The profile remains the stable bootstrap location across moves and restores.
// A plan never changes the running connection. The last writes are included
// when the next process opens the library with exclusive ownership.
export class DatabaseLocation{
 private previewPlan?:{token:string;folder:string;expires:number};
 private writing=false;
 constructor(private db:LuminaDatabase,private profile:string,private protectedPaths:()=>string[],private idle:()=>boolean){}
 async status(){
  const state=await location(this.profile);
  return {database:databaseFilename(this.db),bytes:databaseSize(this.db),pending:state.pending??null,result:state.result??null,ready:!this.writing&&this.idle()};
 }
 async preview(folder:string){
  const value=await checkTarget(this.db,this.profile,folder,this.protectedPaths());
  const token=randomUUID();
  this.previewPlan={token,folder,expires:Date.now()+600000};
  return {...value,token};
 }
 async update(request:{token:string;keep:boolean}|null,authorize:()=>void){
  if(this.writing)throw Error('正在保存迁移设置，请稍候。');
  this.writing=true;
  try{
   const state=await location(this.profile),plan=this.previewPlan;
   if(state.active!==databaseFilename(this.db))throw Error('数据库位置已变化，请重启后重试。');
   if(request){
    if(state.pending||!plan||plan.token!==request.token||plan.expires<Date.now())throw Error('迁移确认已过期，请重新选择目录。');
    const {target}=await checkTarget(this.db,this.profile,plan.folder,this.protectedPaths());
    if(!this.idle())throw Error('请先暂停或完成正在运行的任务，再安排迁移。');
    state.pending={target,keep:request.keep};
   }else delete state.pending;
   authorize();
   await durableJson(manifest(this.profile),state);
   this.previewPlan=undefined;
   return await this.status();
  }finally{this.writing=false;}
 }
}

// Called only by the desktop host before watchers, LAN or user commands start.
export async function openLocatedDatabase(profile:string,progress?:(message:string)=>void):Promise<{db:LuminaDatabase;release:()=>void}>{
 profile=path.resolve(profile);
 const releases=[acquireCoreLease(profile)];
 const release=()=>{while(releases.length)releases.pop()!();};
 try{
  const state=await location(profile),source=state.active;
  const restore=await exists(path.join(path.dirname(source),'restore-plan.json'));
  if(!restore&&(state.pending||source!==profile)){
   const info=await exists(source);
   if(!info?.isFile()||info.size<100)throw Error('迁移后的数据库不可用，请接入原磁盘后重试。');
  }
  if(source!==profile)releases.push(acquireCoreLease(source));
  await applyPendingRestore(source);
  if(state.pending){
   const {target,keep}=state.pending;
   let destination:LuminaDatabase|undefined,unlock:(()=>void)|undefined,created=false;
   try{
    progress?.('正在准备数据库迁移…');
    if(restore)throw Error('已优先恢复备份，请重新安排迁移。');
    const reader=readOnlyDatabase(source);
    try{
     await checkTarget(reader,profile,path.dirname(target),[process.env.LUMINA_DEFAULT_VAULT_DIR??'',process.env.LUMINA_DEFAULT_CACHE_DIR??'']);
     if(reader.prepare("SELECT 1 FROM tasks WHERE status IN('running','queued') LIMIT 1").get())throw Error('请先暂停或完成正在运行的任务，再安排迁移。');
    }finally{reader.close();}
    unlock=acquireCoreLease(target);
    checkpointDatabase(source);
    if(await exists(source+'-wal')||await exists(source+'-journal'))throw Error('原数据库仍在使用，请稍后重试。');
    progress?.('正在复制索引数据库…');
    await copyFile(source,target,constants.COPYFILE_EXCL);created=true;
    const handle=await open(target,'r+');try{await handle.sync();}finally{await handle.close();}
    progress?.('正在校验数据库副本…');
    if(await digestFile(source)!==await digestFile(target))throw Error('迁移副本校验失败。');
    inspectDatabase(target,schemaVersion);
    destination=openDatabase(target,true);
    const previous=keep?source+'.pre-move-'+randomUUID()+'.db':undefined;
    const next:Location={version:1,active:target,result:{ok:true,previous}};
    await durableJson(manifest(profile),next);
    releases.push(unlock);
    // The switch is committed. Cleanup failure must never switch back.
    try{if(previous)await rename(source,previous);else await unlink(source);}
    catch{next.result={ok:true,previous:source};await durableJson(manifest(profile),next).catch(()=>{});}
    return {db:destination,release};
   }catch(error){
    destination?.close();
    if(created)await unlink(target).catch(()=>{});
    unlock?.();
    await durableJson(manifest(profile),{version:1,active:source,result:{ok:false,error:userErrorMessage(error)}});
   }
  }
  return {db:openDatabase(source,source!==profile||!!state.pending||!!restore),release};
 }catch(error){release();throw error;}
}
