import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {copyFile,lstat,mkdir,rename,unlink,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {appVersion} from '@lumina/contracts';
import {schemaVersion,inspectDatabase,sanitizeRestoredDatabase,snapshotDatabase,preserveSecurityState,readOnlyDatabase,type LuminaDatabase} from '@lumina/storage';
import {absoluteDirectory,newArchive,readJson,durableJson,digestFile,verifyFile,abandonArchive} from './data-archive.js';

const format='lumina-library-backup';
const files=['library.db','preferences.json','manifest.json'];
export function databaseFilename(db:LuminaDatabase){return (db.pragma('database_list') as {name:string;file:string}[]).find(row=>row.name==='main')?.file??'';}
function backupPaths(database:string){const root=path.dirname(database);return {plan:path.join(root,'restore-plan.json'),result:path.join(root,'restore-result.json'),preferences:path.join(root,'restore-preferences.json')};}
export async function inspectBackup(directory:string){
 directory=absoluteDirectory(directory);const manifest=await readJson(path.join(directory,'manifest.json'));
 if(manifest.format!==format||manifest.version!==1||typeof manifest.id!=='string'||!manifest.files)throw new Error('请选择有效的 Lumina 整理数据备份目录');
 // Unlisted WAL content must never affect inspection of the verified snapshot.
 for(const name of ['library.db-wal','library.db-shm','library.db-journal']){
  if(await lstat(path.join(directory,name)).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;}))throw new Error('备份包含未校验的临时数据库文件，请重新创建备份');
 }
 const database=await verifyFile(directory,'library.db',manifest.files['library.db']);
 await verifyFile(directory,'preferences.json',manifest.files['preferences.json']);
 const preferences=await readJson(path.join(directory,'preferences.json'));validatePreferences(preferences);
 return {directory,manifest,summary:inspectDatabase(database,schemaVersion),preferences};
}
function validatePreferences(value:unknown):asserts value is Record<string,string>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>256||Object.entries(value).some(([key,val])=>!key.startsWith('lumina.')||typeof val!=='string'||val.length>65536)||JSON.stringify(value).length>1024*1024)throw new Error('备份中的界面设置无效');
}

export class LibraryBackups{
 private busy=false;private plans=new Map<string,{directory:string;hash:string;at:number}>();
 locked=false;
 get inProgress(){return this.busy;}
 constructor(private db:LuminaDatabase,private canRestore:()=>boolean,private notify:()=>void){}
 async status(){const database=databaseFilename(this.db),last=this.db.prepare("SELECT value_json AS value FROM settings WHERE key='backup-last'").get() as {value:string}|undefined;return {busy:this.busy,pending:database?existsSync(backupPaths(database).plan):false,last:last?JSON.parse(last.value):null,lastRestore:database&&existsSync(backupPaths(database).result)?await readJson(backupPaths(database).result):null,databasePath:database,vaultConfigured:Boolean(this.db.prepare("SELECT 1 FROM settings WHERE key='security-vault'").get())};}
 async create(directory:string,preferences:Record<string,string>){
  validatePreferences(preferences);if(this.busy)throw new Error('备份或恢复正在处理中，请稍候');this.busy=true;
  let target:string|undefined;
  try{
   target=await newArchive(directory,'Lumina-backup-'+new Date().toISOString().slice(0,10));
   await snapshotDatabase(this.db,path.join(target,'library.db'));
   const summary=inspectDatabase(path.join(target,'library.db'),schemaVersion);
   await durableJson(path.join(target,'preferences.json'),preferences);
   const entries:Record<string,{bytes:number;sha256:string}>={};for(const name of files.slice(0,2)){const file=path.join(target,name);entries[name]={bytes:(await lstat(file)).size,sha256:await digestFile(file)};}
   const manifest={format,version:1,id:randomUUID(),appVersion,createdAt:new Date().toISOString(),summary,files:entries,includesOriginals:false,includesCache:false,includesVaultFiles:false};
   await durableJson(path.join(target,'manifest.json'),manifest);await inspectBackup(target);
   this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('backup-last',?)").run(JSON.stringify({directory:target,createdAt:manifest.createdAt}));
   this.notify();return {directory:target,...manifest};
  }catch(error){if(target)await abandonArchive(target,files);throw error;}finally{this.busy=false;}
 }
 async preview(directory:string){
  const value=await inspectBackup(directory),token=randomUUID(),backup=readOnlyDatabase(path.join(value.directory,'library.db'));
  try{const ids=new Set((backup.prepare('SELECT id FROM albums').all() as {id:string}[]).map(row=>row.id));for(const row of this.db.prepare('SELECT album_id FROM account_album_acl WHERE can_view=0 OR can_export=0').all() as {album_id:string}[])if(!ids.has(row.album_id))throw new Error('备份缺少当前受限相册，请先核对账号的相册权限后再恢复');}finally{backup.close();}
  this.plans.clear();this.plans.set(token,{directory:value.directory,hash:await digestFile(path.join(value.directory,'manifest.json')),at:Date.now()});
  return {token,directory:value.directory,createdAt:value.manifest.createdAt,version:value.manifest.appVersion,...value.summary};
 }
 async stage(token:string){
  const plan=this.plans.get(token);if(!plan||Date.now()-plan.at>10*60*1000)throw new Error('恢复确认已过期，请重新选择备份');
  if(this.busy||!this.canRestore())throw new Error('请等待当前任务结束，或先暂停任务后再恢复备份');
  const database=databaseFilename(this.db);if(!database)throw new Error('当前数据库不支持恢复');this.busy=true;this.locked=true;
  const id=randomUUID(),next=database+'.restore-'+id,preferences=next+'.json';
  try{
   const checked=await inspectBackup(plan.directory);if(await digestFile(path.join(plan.directory,'manifest.json'))!==plan.hash)throw new Error('备份已变化，请重新确认');
   await copyFile(path.join(checked.directory,'library.db'),next);await verifyFile(path.dirname(next),path.basename(next),checked.manifest.files['library.db']);
   await durableJson(preferences,checked.preferences);
   await durableJson(backupPaths(database).plan,{version:1,id,next,preferences,sha256:await digestFile(next),source:checked.directory,phase:'staged'});
   this.plans.clear();this.notify();return {restartRequired:true};
  }catch(error){this.locked=false;await unlink(next).catch(()=>{});await unlink(preferences).catch(()=>{});throw error;}finally{this.busy=false;}
 }
 async cancel(){const database=databaseFilename(this.db),file=backupPaths(database).plan;if(!existsSync(file)){this.locked=false;return {ok:true};}const plan=await readJson(file);if(plan.phase!=='staged')throw new Error('恢复正在进行，不能取消');if(plan.next!==database+'.restore-'+plan.id)throw new Error('恢复计划无效');await unlink(file);await unlink(plan.next).catch(()=>{});await unlink(plan.next+'.json').catch(()=>{});this.locked=false;return {ok:true};}
 async consumePreferences(){const database=databaseFilename(this.db),file=backupPaths(database).preferences;if(!existsSync(file))return null;const value=await readJson(file);validatePreferences(value);return value;}
 async acknowledgePreferences(){const file=backupPaths(databaseFilename(this.db)).preferences;await unlink(file).catch(error=>{if(error.code!=='ENOENT')throw error;});return {ok:true};}
}

// Called only before the core opens the live database. The original file is
// renamed, never overwritten; a crash between the two renames is recoverable.
export async function applyPendingRestore(database:string){
 const paths=backupPaths(database);if(!existsSync(paths.plan))return;
 const plan=await readJson(paths.plan),next=database+'.restore-'+plan.id,previous=database+'.before-restore-'+plan.id;
 if(plan.version!==1||plan.next!==next||plan.preferences!==next+'.json'||!/^[a-f0-9-]{36}$/u.test(plan.id))throw new Error('恢复计划无效，已保留当前数据');
 try{
  if(plan.phase==='staged'){
   if(await digestFile(next)!==plan.sha256)throw new Error('待恢复备份校验失败');
   inspectDatabase(next,schemaVersion);sanitizeRestoredDatabase(next);await checkpointDatabase(database);preserveSecurityState(next,database);inspectDatabase(next,schemaVersion);
   plan.targetHash=await digestFile(next);plan.phase='switching';await durableJson(paths.plan,plan);
  }
  if(existsSync(next)){
   if(existsSync(database)&&!existsSync(previous)){
    // The old core has exited; its WAL must be merged before preserving it.
    await checkpointDatabase(database);await rename(database,previous);
   }
   if(existsSync(database))throw new Error('恢复目录状态冲突，已保留原数据');
   await rename(next,database);
  }
  if(await digestFile(database)!==plan.targetHash)throw new Error('恢复后数据库校验失败');
  inspectDatabase(database,schemaVersion);
  const preferences=await readJson(plan.preferences);validatePreferences(preferences);await durableJson(paths.preferences,preferences);
  await durableJson(paths.result,{ok:true,at:new Date().toISOString(),previous,source:plan.source});
  await unlink(paths.plan);await unlink(plan.preferences).catch(()=>{});
 }catch(error){
  if(existsSync(previous)){if(existsSync(database))await rename(database,database+'.failed-restore-'+randomUUID());await rename(previous,database);}
  await durableJson(paths.result,{ok:false,at:new Date().toISOString(),error:error instanceof Error?error.message:String(error)});
  await unlink(paths.plan).catch(()=>{});await unlink(next).catch(()=>{});await unlink(plan.preferences).catch(()=>{});
  // Startup can safely continue with the original library after a failed swap.
  if(!existsSync(database))throw error;
 }
}
import {checkpointDatabase} from '@lumina/storage';
