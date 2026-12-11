import {migrateLegacyTagPaths} from '@lumina/storage';
import {assertTaskCapacity} from './task-capacity.js';
import {VaultLocation} from './vault-location.js';
import {VaultJobs,type VaultJob} from './vault-jobs.js';
import {managedAlbumPrivacyScope} from './directory-album-visibility.js';
import {VaultAlbums} from './vault-albums.js';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {mkdir,lstat,unlink,link,utimes} from 'node:fs/promises';
import path from 'node:path';
import {syncMediaSearchIndex,deleteMediaSearchIndex,rawMedia,refreshMediaStats,reconcileAllCovers,vaultPathHash,type LuminaDatabase} from '@lumina/storage';
import type {M3SecurityCommand,VaultStatus,VaultChange} from '@lumina/contracts';
import {hashFile,unlinkWithRetry} from './file-operations.js';
import {LocalSecurity,type Principal} from './local-security.js';
import {deriveKey,normalizeCode,recoveryCode,type DeriveKey} from './secure-kdf.js';
import {seal,unseal,encryptFile,decryptFile,readEncryptedRange,verifyEncryptedFile} from './vault-crypto.js';
type Wrapped={salt:string;value:string};
type Config={version:1;id:string;wraps:Record<string,Wrapped>;recovery:Wrapped};
type Item={id:string;source_media_id:string;source_path_hash:string;metadata:string;state:string;error:string|null};
type Snapshot={media:Record<string,any>;tables:Record<string,Record<string,any>[]>;covers:{id:string}[];kind:string;name:string;size:number;path:string;sha256?:string;restorePath?:string;tempPath?:string;tempOwned?:boolean};
const tables=['directory_album_media','directory_media_tags','media_details','media_tags','media_tag_paths','media_tag_origins','hidden_media','album_media','similarity_features','tag_visibility_exceptions','album_exclusions'];
export class Vault{
 private key?:Buffer;private owner?:Principal;private expires=0;private timer?:ReturnType<typeof setTimeout>;private active?:{id:string;abort:AbortController;work:Promise<void>};private writing=new Set<string>();
 private summaries=new Map<string,{encoded:string;value:{name:string;kind:string;size:number}}>();private summaryBytes=0;private albumList?:ReturnType<VaultAlbums['list']>;
 private previewList?:string[];
 private invalidateReads(){this.albumList=undefined;this.previewList=undefined;}
 private contentChanged(mediaIds:string[]=[],itemIds:string[]=[]){this.invalidateReads();if(this.onContent)this.onContent({mediaIds,itemIds});else this.onLock();}
 private progressAt=0;private noticeAt=0;private progressPhase='';
 private notifyProgress(){const now=Date.now();if(now-this.noticeAt<500)return;this.noticeAt=now;this.notify();}
 private progress(phase:string,done=0,total=0){const id=this.active?.id;if(!id)return;const now=Date.now();if(phase===this.progressPhase&&now-this.progressAt<200)return;this.progressAt=now;this.progressPhase=phase;this.db.prepare("UPDATE tasks SET payload_json=json_set(COALESCE(payload_json,'{}'),'$.info.phase',?,'$.info.currentPercent',?),updated_at=CURRENT_TIMESTAMP WHERE id=?").run(phase,total?Math.min(100,Math.floor(done/total*100)):0,id);this.notifyProgress();}
 private pendingTimer?:ReturnType<typeof setTimeout>;
 private pending?:{config:Config;key:Buffer;at:number;actor:Principal;directory?:string};
 readonly location:VaultLocation;
 get directory(){return this.location.directory;}
 constructor(private db:LuminaDatabase,legacyDirectory:string,private security:LocalSecurity,private notify:()=>void,private onLock:()=>void,private idle:()=>boolean,private thumbnail:(id:string)=>Promise<string|undefined>,private purge:(media:any)=>Promise<void>,private derive:DeriveKey=deriveKey,private onContent?:(change:VaultChange)=>void,preferredDirectory?:string){
  this.location=new VaultLocation(db,legacyDirectory,preferredDirectory,notify);
  db.prepare("UPDATE vault_jobs SET state='paused' WHERE state IN('running','queued')").run();db.prepare("UPDATE tasks SET status='paused' WHERE kind='vault' AND status IN('running','queued')").run();db.prepare("UPDATE vault_jobs SET error='任务已取消，已完成的文件操作保留' WHERE state='cancelled' AND error='任务已暂停，已完成的文件操作保留'").run();db.prepare("UPDATE tasks SET error_message='任务已取消，已完成的文件操作保留' WHERE kind='vault' AND status='cancelled' AND error_message='任务已暂停，已完成的文件操作保留'").run();new VaultJobs(db).reconcile();
 }
 private expirePending(){clearTimeout(this.pendingTimer);this.pendingTimer=setTimeout(()=>{this.pending?.key.fill(0);this.pending=undefined;},600000);this.pendingTimer.unref();}
 private config(){const row=this.db.prepare("SELECT value_json FROM settings WHERE key='security-vault'").get() as {value_json:string}|undefined;if(!row)return null;const value=JSON.parse(row.value_json) as Config;if(value.version!==1||!value.id||!value.wraps||!value.recovery)throw new Error('保险库配置无效，请保留数据并使用备份恢复');return value;}
 private save(config:Config){this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('security-vault',?)").run(JSON.stringify(config));}
 private async wrap(key:Buffer,secret:string,aad:string):Promise<Wrapped>{const salt=randomBytes(16),derived=await this.derive(secret,salt);try{return {salt:salt.toString('hex'),value:seal(derived,key,aad).toString('base64')};}finally{derived.fill(0);}}
 private async unwrap(value:Wrapped,secret:string,aad:string){if(!/^[a-f0-9]{32}$/u.test(value.salt)||value.value.length>1024)throw new Error('保险库密钥格式无效');const derived=await this.derive(secret,Buffer.from(value.salt,'hex'));try{const key=unseal(derived,Buffer.from(value.value,'base64'),aad);if(key.length!==32){key.fill(0);throw Error();}return key;}catch{throw new Error('无法解锁保险库，请核对密码或使用独立保险库恢复码');}finally{derived.fill(0);}}
 private failLimit(){const row=this.db.prepare("SELECT failures,locked_until AS until FROM security_login_limits WHERE key='vault-recovery'").get() as {failures:number;until:number}|undefined;if(row&&row.until>Date.now())throw new Error('保险库恢复码尝试过多，请在5分钟后重试');return row;}
 private async recoverKey(code:string,actor?:Principal){const row=this.failLimit(),config=this.config();if(!config)throw new Error('保险库尚未创建');try{const key=await this.unwrap(config.recovery,normalizeCode(code),'vault-recovery:'+config.id);this.db.prepare("DELETE FROM security_login_limits WHERE key='vault-recovery'").run();return key;}catch(error){const failures=(row?.until&&row.until<=Date.now()?0:row?.failures??0)+1;this.db.prepare("INSERT OR REPLACE INTO security_login_limits VALUES('vault-recovery',?,?)").run(failures,failures>=5?Date.now()+300000:0);this.security.audit(actor??this.security.requireAdmin(),'vault.recover','denied',{});throw error;}}
 async recoverAccount(username:string,password:string,code:string){
  return this.security.withRecoveryAdmin(username,password,async(actor,check)=>{
   if(!this.idle())throw new Error('请先暂停或完成当前任务，再执行救援操作');this.lock();const key=await this.recoverKey(code,actor);
   try{const config=this.config()!,wrap=await this.wrap(key,password,'vault-account:'+config.id+':'+actor.id);check();config.wraps[actor.id]=wrap;this.save(config);this.security.audit(actor,'recovery.restoreVault','success',{});return {ok:true,locked:true};}finally{key.fill(0);this.lock();}
  });
 }
 private use(){if(!this.key||!this.owner||Date.now()>=this.expires){this.lock();throw new Error('保险库已锁定，请重新验证');}try{this.security.assertCurrent(this.owner);}catch(error){this.lock();throw error;}return this.key;}
 private touch(){this.expires=Date.now()+300000;clearTimeout(this.timer);this.timer=setTimeout(()=>this.lock(),300000);this.timer.unref();}
 lock(){this.summaries.clear();this.summaryBytes=0;this.invalidateReads();this.active?.abort.abort();this.key?.fill(0);this.key=undefined;this.owner=undefined;this.expires=0;clearTimeout(this.timer);this.pending?.key.fill(0);this.pending=undefined;clearTimeout(this.pendingTimer);this.onLock();}
 close(){this.location.close();this.lock();}
 get busy(){return Boolean(this.active)||this.location.busy;}
 isActive(id:string){return this.active?.id===id||this.location.isActive(id);}
 status():VaultStatus{if(this.key&&Date.now()>=this.expires)this.lock();return {configured:Boolean(this.config()),unlocked:Boolean(this.key),busy:this.busy,...this.location.status(),expiresAt:this.key?this.expires:null,directory:this.directory,pending:(this.db.prepare("SELECT COUNT(*) AS n FROM vault_items WHERE state<>'sealed'").get() as {n:number}).n};}
 isWriting(file:string){return this.writing.has(path.resolve(file).toLowerCase());}
 private snapshot(id:string):Snapshot{
  const media=this.db.prepare('SELECT * FROM media WHERE id=?').get(id) as Record<string,any>|undefined;if(!media)throw new Error('媒体已不存在');if(this.db.prepare('SELECT 1 FROM trash_entries WHERE media_id=?').get(id))throw new Error('请先从回收站还原媒体');
  // Derived pairing data is regenerated by SQLite, never restored as a column.
  delete media.live_pair_key;
  const found:Snapshot={media,tables:{},covers:this.db.prepare('SELECT id FROM albums WHERE manual_cover_media_id=?').all(id) as {id:string}[],name:media.file_name,kind:media.kind,size:media.size_bytes,path:media.absolute_path};
  for(const table of tables)if(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))found.tables[table]=this.db.prepare(`SELECT * FROM ${table} WHERE media_id=?`).all(id) as Record<string,any>[];
  return found;
 }
 private metadata(item:Item,key=this.use()):Snapshot{const bytes=unseal(key,Buffer.from(item.metadata,'base64'),'vault-metadata:'+item.id);try{return JSON.parse(bytes.toString('utf8'));}finally{bytes.fill(0);}}
 private summary(item:Item,key=this.use()){
  const cached=this.summaries.get(item.id);if(cached?.encoded===item.metadata&&this.key?.equals(key)){this.summaries.delete(item.id);this.summaries.set(item.id,cached);return cached.value;}
  if(cached){this.summaryBytes-=cached.encoded.length;this.summaries.delete(item.id);}
  const meta=this.metadata(item,key),value={name:meta.name,kind:meta.kind,size:meta.size};
  if(this.key?.equals(key)&&item.metadata.length<=4194304){this.summaries.set(item.id,{encoded:item.metadata,value});this.summaryBytes+=item.metadata.length;while(this.summaries.size>100||this.summaryBytes>4194304){const first=this.summaries.keys().next().value!;this.summaryBytes-=this.summaries.get(first)!.encoded.length;this.summaries.delete(first);}}
  return value;
 }
 private encode(id:string,value:Snapshot,key:Buffer){return seal(key,Buffer.from(JSON.stringify(value)),'vault-metadata:'+id).toString('base64');}
 private item(id:string){const item=this.db.prepare('SELECT * FROM vault_items WHERE id=?').get(id) as Item|undefined;if(!item)throw new Error('保险库项目不存在');return item;}
 private file(id:string,kind='original'){if(!/^[a-f0-9-]{36}$/u.test(id))throw new Error('保险库项目无效');return path.join(this.directory,id+(kind==='thumbnail'?'.lvt':'.lva'));}
 private restoreAllPlan(){const items=this.db.prepare('SELECT * FROM vault_items ORDER BY id').all() as Item[],groups=new VaultAlbums(this.db,()=>this.use()).allScopes();const albumMetadata=this.db.prepare('SELECT id,metadata FROM vault_album_groups ORDER BY id').all();return {items,groups,count:items.length,sizeBytes:items.reduce((sum,item)=>sum+this.summary(item).size,0),albumCount:groups.reduce((sum,group)=>sum+group.albumIds.length,0),revision:createHash('sha256').update(JSON.stringify({items,albumMetadata})).digest('hex')};}
 private createJob(id:string,action:'import'|'restore',ids:string[],options:any,label:string){
  const sources:string[]=options.sourceMediaIds??(action==='import'?ids:ids.map(itemId=>this.item(itemId).source_media_id));options={...options,sourceMediaIds:sources};const jobs=new VaultJobs(this.db);
  this.db.transaction(()=>{jobs.opposite(action,sources,Boolean(options.restoreAll));if(action==='restore'&&options.albumGroup)jobs.supersedeGroup(options.albumGroup);assertTaskCapacity(this.db);this.db.prepare('INSERT INTO vault_jobs(id,action,items,options) VALUES(?,?,?,?)').run(id,action,JSON.stringify(ids),JSON.stringify(options));this.db.prepare("INSERT INTO tasks(id,kind,status,total,payload_json) VALUES(?,'vault','paused',?,?)").run(id,ids.length,JSON.stringify({action,options:{action},info:{action:label,total:ids.length}}));})();
 }
 async handle(command:Extract<M3SecurityCommand,{type:`vault.${string}`}>) :Promise<any>{
  const actor=this.security.requireAdmin();if(actor.id==='local'||!this.security.enabled())throw new Error('请先启用并登录管理员账号');
  if(command.type==='vault.status')return this.status();
  if(command.type==='vault.lock'){this.lock();this.security.audit(actor,command.type,'success',{});return {ok:true};}
  if(this.location.busy&&!['vault.status','vault.lock','vault.control'].includes(command.type))throw new Error('保险库目录正在迁移，请稍后再预览或编辑');
  if(['vault.import','vault.restore','vault.importAlbum','vault.restoreAlbum','vault.restoreAll','vault.deleteEmptyAlbum','vault.resume','vault.prepare','vault.confirm','vault.rotateRecovery'].includes(command.type))this.location.assertMutable();
  if(command.type==='vault.locationPreview'){this.use();if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再迁移保险库');return this.location.preview(command.directory,this.config()!.id);}
  if(command.type==='vault.locationMove'){this.use();if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再迁移保险库');this.lock();return this.location.start(command.token,()=>this.security.assertCurrent(actor));}
  if(command.type==='vault.prepare')return this.security.exclusive(async()=>{
   if(this.config())throw new Error('保险库已经创建');await this.security.reauthenticateAdmin(command.password);const key=randomBytes(32),code=recoveryCode(),id=randomUUID();
   try{const config:Config={version:1,id,wraps:{[actor.id]:await this.wrap(key,command.password,'vault-account:'+id+':'+actor.id)},recovery:await this.wrap(key,normalizeCode(code),'vault-recovery:'+id)};this.security.assertCurrent(actor);this.pending?.key.fill(0);this.pending={config,key,actor,at:Date.now(),directory:command.directory??this.directory};this.expirePending();return {recoveryCode:code};}catch(error){key.fill(0);throw error;}
  });
  if(command.type==='vault.confirm')return this.security.exclusive(async()=>{
   const pending=this.pending;if(!pending||Date.now()-pending.at>600000)throw new Error('保险库保存确认已过期，请重新创建');this.security.assertCurrent(pending.actor);const checked=await this.unwrap(pending.config.recovery,normalizeCode(command.recoveryCode),'vault-recovery:'+pending.config.id);checked.fill(0);if(this.config()&&this.config()!.id!==pending.config.id)throw new Error('保险库已经创建');if(!this.config())await this.location.initial(pending.directory??this.directory,pending.config.id,()=>this.security.assertCurrent(pending.actor));else await mkdir(this.directory,{recursive:true});this.security.assertCurrent(pending.actor);this.save(pending.config);this.key?.fill(0);this.key=pending.key;this.owner=actor;this.pending=undefined;clearTimeout(this.pendingTimer);this.touch();this.security.audit(actor,'vault.configure','success',{});this.notify();return this.status();
  });
  if(command.type==='vault.unlock')return this.security.exclusive(async()=>{
   await this.security.reauthenticateAdmin(command.password);const config=this.config(),wrapped=config?.wraps[actor.id];if(!config||!wrapped)throw new Error('此管理员尚未关联保险库，请使用独立保险库恢复码');const key=await this.unwrap(wrapped,command.password,'vault-account:'+config.id+':'+actor.id);this.security.assertCurrent(actor);this.key?.fill(0);this.key=key;this.owner=actor;this.touch();this.security.audit(actor,command.type,'success',{});this.notify();return this.status();
  });
  if(command.type==='vault.recover')return this.security.exclusive(async()=>{
   await this.security.reauthenticateAdmin(command.password);const key=await this.recoverKey(command.recoveryCode),config=this.config()!;
   try{const wrapped=await this.wrap(key,command.password,'vault-account:'+config.id+':'+actor.id);this.security.assertCurrent(actor);config.wraps[actor.id]=wrapped;this.save(config);this.key?.fill(0);this.key=Buffer.from(key);this.owner=actor;this.touch();this.security.audit(actor,command.type,'success',{});this.notify();return this.status();}finally{key.fill(0);}
  });
  if(command.type==='vault.rotateRecovery')return this.security.exclusive(async()=>{
   await this.security.reauthenticateAdmin(command.password);const key=await this.recoverKey(command.oldRecoveryCode),config=this.config()!,code=recoveryCode();try{config.recovery=await this.wrap(key,normalizeCode(code),'vault-recovery:'+config.id);this.pending?.key.fill(0);this.pending={config,key:Buffer.from(key),actor,at:Date.now()};this.expirePending();this.security.audit(actor,'vault.prepareRecovery','success',{});return {recoveryCode:code};}finally{key.fill(0);}
  });
  if(command.type==='vault.control'){
   if(this.location.pending)throw new Error('请先完成或取消目录迁移，再修改保险库文件任务');
   const job=this.db.prepare('SELECT items,state FROM vault_jobs WHERE id=?').get(command.id) as {items:string;state:string}|undefined;if(!job)throw new Error('保险库任务不存在');if(job.state==='completed'||new VaultJobs(this.db).superseded(command.id))return {ok:true,status:job.state};
   const active=this.active?.id===command.id?this.active:undefined;active?.abort.abort();this.db.prepare('UPDATE vault_jobs SET state=? WHERE id=?').run(command.action==='cancel'?'cancelled':'paused',command.id);this.db.prepare('UPDATE tasks SET status=? WHERE id=?').run(command.action==='cancel'?'cancelled':'paused',command.id);if(active)await active.work;
   if(command.action==='cancel')for(const item of this.db.prepare("SELECT v.id FROM vault_items v JOIN media m ON m.id=v.source_media_id WHERE v.state='importing' AND v.source_media_id IN(SELECT value FROM json_each(?))").all(job.items) as {id:string}[]){await unlink(this.file(item.id)).catch(error=>{if(error.code!=='ENOENT')throw error;});await unlink(this.file(item.id,'thumbnail')).catch(error=>{if(error.code!=='ENOENT')throw error;});this.db.prepare("DELETE FROM vault_items WHERE id=? AND state='importing'").run(item.id);}
   this.invalidateReads();this.security.audit(actor,command.type,'success',{id:command.id,action:command.action});this.notify();return {ok:true};
  }
  const key=this.use(),albumVault=new VaultAlbums(this.db,()=>this.use());
  if(command.type==='vault.albums')return this.albumList??=albumVault.list();
  if(command.type==='vault.restoreAllPreview'){const {items,groups,...plan}=this.restoreAllPlan();return plan;}
  if(command.type==='vault.emptyAlbumPreview'){const plan=albumVault.emptyPlan(command.groupId,command.albumId);return {revision:plan.revision,count:plan.albumIds.length};}
  if(command.type==='vault.deleteEmptyAlbum'){if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再整理保险库');const plan=albumVault.emptyPlan(command.groupId,command.albumId);if(plan.revision!==command.revision)throw new Error('相册内容已变化，请重新确认');new VaultJobs(this.db).opposite('restore',plan.mediaIds);const value=albumVault.deleteEmpty(command.groupId,command.albumId,command.revision);this.security.audit(actor,command.type,'success',{groupId:command.groupId,albumId:command.albumId,removed:value.removed});this.contentChanged();this.notify();return {removed:value.removed};}
  if(command.type==='vault.restoreAll'){if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再整理保险库');const plan=this.restoreAllPlan();if(plan.revision!==command.revision)throw new Error('保险库内容已变化，请重新确认');const id=randomUUID();this.createJob(id,'restore',plan.items.map(item=>item.id),{restoreAll:true,albumGroups:plan.groups},'全部移出并还原');return this.startJob(id,actor);}

  if(command.type==='vault.importAlbum'||command.type==='vault.restoreAlbum'){
   if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再整理保险库');
   const id=randomUUID();let ids:string[],action:'import'|'restore',options:any;
   if(command.type==='vault.importAlbum'){const scope=await managedAlbumPrivacyScope(this.db,command.albumId);this.security.assertCurrent(actor);this.use();if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再整理保险库');const group=albumVault.prepare(command.albumId,command.revision,scope.albums.map(row=>row.id));ids=group.mediaIds;action='import';options={albumGroup:group.id};this.db.prepare('UPDATE vault_album_groups SET import_task_id=? WHERE id=?').run(id,group.id);}
   else{const plan=albumVault.restorePlan(command.groupId,command.albumId);ids=plan.ids;action='restore';options={albumGroup:command.groupId,albumIds:plan.albumIds,sourceMediaIds:plan.mediaIds,directory:command.directory};}
   this.createJob(id,action,ids,options,action==='import'?'加密相册':'移出加密相册');this.contentChanged(action==='import'?ids:[],action==='restore'?ids:[]);return this.startJob(id,actor);
  }
  if(command.type==='vault.touch'){this.touch();return {ok:true};}
  if(command.type==='vault.playlist')return this.previewList??=(this.db.prepare("SELECT id FROM vault_items WHERE state='sealed' ORDER BY created_at DESC,id").all() as {id:string}[]).map(row=>row.id);
  if(command.type==='vault.playbackItems'){const rows=this.db.prepare("SELECT * FROM vault_items WHERE state='sealed' AND id IN(SELECT value FROM json_each(?))").all(JSON.stringify(command.ids)) as Item[],found=new Map(rows.map(item=>{const meta=this.summary(item,key);return [item.id,{id:item.id,name:meta.name,kind:meta.kind,sizeBytes:meta.size,state:item.state}] as const;}));return command.ids.map(id=>found.get(id)).filter(Boolean);}
  if(command.type==='vault.items'){const items=(this.db.prepare('SELECT * FROM vault_items ORDER BY created_at DESC,id LIMIT ? OFFSET ?').all(command.limit,command.offset) as Item[]).map(item=>{const meta=this.summary(item,key);return {id:item.id,name:meta.name,kind:meta.kind,sizeBytes:meta.size,state:item.state,error:item.error};});return {items,total:(this.db.prepare('SELECT COUNT(*) AS n FROM vault_items').get() as {n:number}).n};}
  if(command.type==='vault.read'){const item=this.item(command.id);if(item.state!=='sealed')throw new Error('该项目正在整理，暂不可预览');const meta=this.summary(item,key),part=await readEncryptedRange(this.file(item.id,command.kind),key,item.id,command.kind,command.offset,command.length);try{this.use();if(this.item(command.id).state!=='sealed')throw new Error('该项目正在整理，暂不可预览');return {data:part.bytes.toString('base64'),size:part.size,kind:meta.kind,name:meta.name};}finally{part.bytes.fill(0);}}

  if(command.type==='vault.resume'){this.touch();return this.startJob(command.id,actor);}
  if(command.type==='vault.import'||command.type==='vault.restore'){
   this.touch();if(this.active||!this.idle())throw new Error('请先暂停或完成其他文件任务，再整理保险库');const ids=[...new Set(command.type==='vault.import'?command.mediaIds:command.ids)],id=randomUUID();
   if(command.type==='vault.import')for(const mediaId of ids)this.snapshot(mediaId);else for(const itemId of ids)this.item(itemId);
   const action=command.type==='vault.import'?'import':'restore',options={directory:command.type==='vault.restore'?command.directory:undefined};this.createJob(id,action,ids,options,action==='import'?'移入保险库':'移出保险库');return this.startJob(id,actor);
  }
  throw new Error('无效的保险库操作');
 }
 async changeAccountPassword<T>(accountId:string,oldPassword:string,newPassword:string,action:()=>Promise<T>){
  const config=this.config(),wrapped=config?.wraps[accountId];if(!config||!wrapped)return action();
  const key=await this.unwrap(wrapped,oldPassword,'vault-account:'+config.id+':'+accountId);
  try{const next=await this.wrap(key,newPassword,'vault-account:'+config.id+':'+accountId),result=await action(),current=this.config();if(current?.id===config.id){current.wraps[accountId]=next;this.save(current);}return result;}finally{key.fill(0);}
 }
 private startJob(id:string,actor:Principal){
  if(this.active)throw new Error('保险库任务正在处理中');this.use();const job=this.db.prepare('SELECT * FROM vault_jobs WHERE id=?').get(id) as {id:string;action:string;items:string;options:string;position:number;state:string}|undefined;if(!job)throw new Error('保险库任务不存在');if(job.state==='completed')return {id,status:'completed'};new VaultJobs(this.db).assertResume(job as VaultJob);if(!this.idle())throw new Error('请先暂停或完成其他文件任务，再整理保险库');
  assertTaskCapacity(this.db,id);const abort=new AbortController();this.db.prepare("UPDATE vault_jobs SET state='running',error=NULL WHERE id=?").run(id);this.db.prepare("UPDATE tasks SET status='running',error_message=NULL WHERE id=?").run(id);const work=this.runJob(job,actor,abort.signal);this.active={id,abort,work};void work.finally(()=>{if(this.active?.id===id)this.active=undefined;this.notify();});this.notify();return {id};
 }
 private async runJob(job:{id:string;action:string;items:string;options:string;position:number},actor:Principal,signal:AbortSignal){
  const ids=JSON.parse(job.items) as string[],options=JSON.parse(job.options);let position=job.position,lastSummary=Date.now();
  try{for(;position<ids.length;position++){signal.throwIfAborted();this.security.assertCurrent(actor);this.use();if(job.action==='import')await this.importOne(ids[position]!,signal);else await this.restoreOne(ids[position]!,options.directory,signal);this.invalidateReads();this.db.transaction(()=>{this.db.prepare('UPDATE vault_jobs SET position=? WHERE id=?').run(position+1,job.id);this.db.prepare('UPDATE tasks SET processed=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(position+1,job.id);})();if(Date.now()-lastSummary>=1000){refreshMediaStats(this.db);reconcileAllCovers(this.db);lastSummary=Date.now();}this.notifyProgress();}
   if(job.action==='restore'&&options.albumGroup&&options.albumIds)new VaultAlbums(this.db,()=>this.use()).completeRestore(options.albumGroup,options.albumIds);
   if(job.action==='restore'){const albums=new VaultAlbums(this.db,()=>this.use());if(options.restoreAll){for(const group of options.albumGroups??[]){if(this.db.prepare('SELECT 1 FROM vault_album_groups WHERE id=?').get(group.groupId))albums.completeRestore(group.groupId,group.albumIds);}}if(!options.albumGroup)albums.restoreFinished();this.contentChanged();}
   this.db.prepare("UPDATE vault_jobs SET state='completed' WHERE id=?").run(job.id);this.db.prepare("UPDATE tasks SET status='completed',processed=total,error_message=NULL,payload_json=json_set(COALESCE(payload_json,'{}'),'$.info.phase','','$.info.currentPercent',0) WHERE id=?").run(job.id);this.security.audit(actor,'vault.'+job.action,'success',{taskId:job.id,count:ids.length});
  }catch(error){const state=signal.aborted?(this.db.prepare('SELECT state FROM vault_jobs WHERE id=?').get(job.id) as {state:string}).state:'failed',status=state==='cancelled'?'cancelled':signal.aborted?'paused':'failed',message=new VaultJobs(this.db).superseded(job.id)?'已由后续保险库操作替代，不能恢复此任务。':signal.aborted?(status==='cancelled'?'任务已取消，已完成的文件操作保留':'任务已暂停，已完成的文件操作保留'):error instanceof Error?error.message:'保险库操作未完成';this.db.prepare('UPDATE vault_jobs SET state=?,error=? WHERE id=?').run(status,message,job.id);this.db.prepare('UPDATE tasks SET status=?,error_message=? WHERE id=?').run(status,message,job.id);this.security.audit(actor,'vault.'+job.action,status==='failed'?'failed':'denied',{taskId:job.id,processed:position,total:ids.length});}
  finally{this.invalidateReads();if(this.db.open){refreshMediaStats(this.db);reconcileAllCovers(this.db);}}
 }
 private async importOne(mediaId:string,signal:AbortSignal){
  let item=this.db.prepare('SELECT * FROM vault_items WHERE source_media_id=?').get(mediaId) as Item|undefined;if(item?.state==='sealed')return;
  const key=Buffer.from(this.use()),meta=item?this.metadata(item,key):this.snapshot(mediaId),id=item?.id??randomUUID();this.writing.add(path.resolve(meta.path).toLowerCase());
  try{
   if(!item){this.db.prepare("INSERT INTO vault_items(id,source_media_id,source_path_hash,metadata,state) VALUES(?,?,?,?, 'importing')").run(id,mediaId,vaultPathHash(meta.path),this.encode(id,meta,key));this.invalidateReads();item=this.item(id);}
   if(item.state==='importing'){
    const original=rawMedia(this.db,mediaId);if(!original)throw new Error('媒体已不存在');
    const current=await lstat(meta.path);if(!current.isFile()||current.isSymbolicLink()||current.size!==meta.size||Math.abs(current.mtimeMs-meta.media.modified_at_ms)>2)throw new Error('原件与索引状态不同，请取消本次移入并刷新目录后重试');
    let sourceHash:string|undefined,verified:{size:number;sha256:string}|undefined;
    // New imports get SHA-256 from the encryption read itself. Only interrupted
    // imports with an existing ciphertext need a separate source read to reuse it.
    const existingCipher=await lstat(this.file(id)).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
    if(existingCipher){this.progress('核对原件');sourceHash=await hashFile(meta.path,signal);try{const saved=await verifyEncryptedFile(this.file(id),key,id,'original',signal);if(saved.size===meta.size&&saved.sha256===sourceHash)verified=saved;}catch{signal.throwIfAborted();}}
    if(!verified){await unlink(this.file(id)).catch(error=>{if(error.code!=='ENOENT')throw error;});const encrypted=await encryptFile(meta.path,this.file(id),key,id,'original',done=>{this.use();this.progress('加密原件',done,meta.size);},signal);sourceHash=encrypted.sha256;}
    this.progress('校验加密副本');verified??=await verifyEncryptedFile(this.file(id),key,id,'original',signal);if(sourceHash!==verified.sha256)throw new Error('加密副本校验失败，原件已保留');meta.sha256=sourceHash;
    let thumbnailReady=false;try{await verifyEncryptedFile(this.file(id,'thumbnail'),key,id,'thumbnail',signal);thumbnailReady=true;}catch{}
    if(!thumbnailReady){this.progress('准备加密预览');const thumbnail=await this.thumbnail(mediaId);signal.throwIfAborted();if(thumbnail){await unlink(this.file(id,'thumbnail')).catch(error=>{if(error.code!=='ENOENT')throw error;});await encryptFile(thumbnail,this.file(id,'thumbnail'),key,id,'thumbnail',()=>{},signal);}}
    signal.throwIfAborted();this.security.assertCurrent(this.owner!);this.db.transaction(()=>{this.db.prepare("UPDATE vault_items SET metadata=?,state='removing',error=NULL WHERE id=?").run(this.encode(id,meta,key),id);deleteMediaSearchIndex(this.db,mediaId);this.db.prepare('DELETE FROM media WHERE id=?').run(mediaId);this.db.prepare('DELETE FROM windows_visibility_queue WHERE media_id=?').run(mediaId);})();this.contentChanged([mediaId]);item=this.item(id);
   }
   if(item.state==='removing'){
    this.progress('清理原件与缓存');await this.purge({id:mediaId,fingerprint:meta.media.fingerprint});signal.throwIfAborted();
    const file=await lstat(meta.path).catch(error=>{if(error.code==='ENOENT')return null;throw error;});if(file){if(!file.isFile()||file.isSymbolicLink()||file.size!==meta.size||Math.abs(file.mtimeMs-meta.media.modified_at_ms)>2)throw new Error('原路径文件已变化，请核对后再移入，保险库副本已保留');this.progress('核对原件');const sourceHash=await hashFile(meta.path,signal);if(sourceHash!==meta.sha256)throw new Error('原路径文件内容已变化，未删除原件');await unlinkWithRetry(meta.path,signal,async()=>{if(await hashFile(meta.path,signal)!==meta.sha256)throw new Error('原路径文件内容已变化，未删除原件');});}
    const remains=await lstat(meta.path).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});if(remains)throw new Error('原文件仍被占用，请关闭使用该文件的程序后继续移入');
    this.db.prepare("UPDATE vault_items SET state='sealed',error=NULL WHERE id=?").run(id);
   }
  }catch(error){if(item)this.db.prepare('UPDATE vault_items SET error=? WHERE id=?').run(error instanceof Error?error.message:'操作未完成',id);else{await unlink(this.file(id)).catch(()=>{});await unlink(this.file(id,'thumbnail')).catch(()=>{});}throw error;}finally{key.fill(0);this.writing.delete(path.resolve(meta.path).toLowerCase());}
 }
 private async restoreOne(id:string,directory:string|undefined,signal:AbortSignal){
  const item=this.item(id),key=Buffer.from(this.use()),meta=this.metadata(item,key);if(!['sealed','restoring','removing','importing'].includes(item.state))throw new Error('请先完成此项的移入整理');
  const target=item.state==='restoring'&&meta.restorePath?meta.restorePath:directory?path.join(path.resolve(directory),path.basename(meta.path)):meta.path;
  this.contentChanged([],[id]);let temp=meta.tempPath,created=false;this.writing.add(path.resolve(target).toLowerCase());
  try{
   if(item.state==='importing'){
    const original=rawMedia(this.db,item.source_media_id),current=await lstat(meta.path).catch(error=>{if(error.code==='ENOENT')return null;throw error;});let saved:{size:number;sha256:string}|undefined;
    try{saved=await verifyEncryptedFile(this.file(id),key,id,'original',signal);}catch{signal.throwIfAborted();}
    if(original&&current?.isFile()&&!current.isSymbolicLink()&&current.size===meta.size&&Math.abs(current.mtimeMs-meta.media.modified_at_ms)<=2){
     if(saved&&await hashFile(meta.path,signal)!==saved.sha256)throw new Error('原件与加密副本内容不同，已保留两份文件，请核对后重试');if(directory)throw new Error('原件仍在原位置，请先取消移入后从图库移动');signal.throwIfAborted();this.security.assertCurrent(this.owner!);
     await unlink(this.file(id)).catch(error=>{if(error.code!=='ENOENT')throw error;});await unlink(this.file(id,'thumbnail')).catch(error=>{if(error.code!=='ENOENT')throw error;});this.db.prepare("DELETE FROM vault_items WHERE id=? AND state='importing'").run(id);return;
    }
    if(!saved||saved.size!==meta.size)throw new Error('原件不可用且加密副本尚未完整，已保留现有数据，请先找回原件');meta.sha256=saved.sha256;item.state='removing';this.db.prepare("UPDATE vault_items SET state='removing',metadata=? WHERE id=?").run(this.encode(id,meta,key),id);
   }
   await mkdir(path.dirname(target),{recursive:true});let existing=await lstat(target).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
   if(existing&&(!['restoring','removing'].includes(item.state)||!existing.isFile()||existing.isSymbolicLink()||existing.size!==meta.size||await hashFile(target,signal)!==meta.sha256))throw new Error('还原位置已存在同名文件，请选择其他目录');
   if(!existing){
    if(temp){const stale=await lstat(temp).catch(error=>{if(error.code==='ENOENT')return null;throw error;});if(stale){if(!meta.tempOwned)throw new Error('还原临时路径已被占用，请核对后移走此临时文件');await unlink(temp);}}
    temp=path.join(path.dirname(target),`.lumina-vault-${id}-${randomUUID()}.tmp`);meta.restorePath=target;meta.tempPath=temp;meta.tempOwned=false;
    this.db.prepare("UPDATE vault_items SET state='restoring',metadata=?,restore_path_hash=?,error=NULL WHERE id=?").run(this.encode(id,meta,key),vaultPathHash(target),id);
    await decryptFile(this.file(id),temp,key,id,'original',done=>{this.use();this.progress('还原文件',done,meta.size);},signal,()=>{created=true;meta.tempOwned=true;this.db.prepare('UPDATE vault_items SET metadata=? WHERE id=?').run(this.encode(id,meta,key),id);});
    if(await hashFile(temp,signal)!==meta.sha256)throw new Error('还原文件校验失败，保险库副本保留');signal.throwIfAborted();this.security.assertCurrent(this.owner!);
    await link(temp,target);await unlink(temp);created=false;await utimes(target,new Date(),new Date(meta.media.modified_at_ms));existing=await lstat(target);
   }
   signal.throwIfAborted();this.security.assertCurrent(this.owner!);this.use();
   this.progress('保存整理信息');this.db.transaction(()=>{
    const media:Record<string,any>={...meta.media,absolute_path:target,file_name:path.basename(target),modified_at_ms:existing!.mtimeMs,fingerprint:createHash('sha256').update(`${target}\0${existing!.size}\0${existing!.mtimeMs}`).digest('hex')};
    delete media.live_pair_key;const columns=Object.keys(media);this.db.prepare(`INSERT INTO media(${columns.join(',')}) VALUES(${columns.map(()=>'?').join(',')})`).run(...columns.map(column=>media[column]));
    for(const table of tables)for(const saved of meta.tables[table]??[]){const row=table==='media_details'?{...saved,file_identity:`${existing!.dev}:${existing!.ino}`,missing:0}:saved,keys=Object.keys(row);try{this.db.prepare(`INSERT OR IGNORE INTO ${table}(${keys.join(',')}) VALUES(${keys.map(()=>'?').join(',')})`).run(...keys.map(column=>row[column]));}catch(error){if(!String(error).includes('FOREIGN KEY'))throw error;}}
    migrateLegacyTagPaths(this.db,{mediaIds:[meta.media.id]});
    for(const cover of meta.covers)this.db.prepare('UPDATE albums SET manual_cover_media_id=? WHERE id=? AND manual_cover_media_id IS NULL').run(meta.media.id,cover.id);syncMediaSearchIndex(this.db,{id:meta.media.id,absolutePath:target,kind:media.kind,sizeBytes:existing!.size,modifiedAtMs:existing!.mtimeMs,fingerprint:media.fingerprint},true);this.db.prepare('DELETE FROM vault_items WHERE id=?').run(id);this.db.prepare('INSERT OR IGNORE INTO windows_visibility_queue(media_id) VALUES(?)').run(meta.media.id);
   })();await unlink(this.file(id)).catch(()=>{});await unlink(this.file(id,'thumbnail')).catch(()=>{});
  }catch(error){if(created&&temp)await unlink(temp).catch(()=>{});this.db.prepare('UPDATE vault_items SET error=? WHERE id=?').run(error instanceof Error?error.message:'还原未完成',id);throw error;}finally{key.fill(0);this.writing.delete(path.resolve(target).toLowerCase());}
 }

}



