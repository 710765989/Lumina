import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,open,lstat,link,unlink,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {lanUploadSchema,lanEditSchema,lanShareSchema,lanWriteSettingsSchema,watermarkSchema} from '@lumina/contracts';
import {mobileAlbums} from './mobile-albums.js';
import {albumDeletionPreview,mediaTagAssignments,rawMedia,addMediaToAlbum,accountAlbumPolicy,validateTagPath,addLibraryRoot,listLibraryRoots,queryRevision,type LuminaDatabase} from '@lumina/storage';
import {scanDirectory,mediaKindFromPath} from './index.js';
import {AccountReader} from './account-reader.js';
import {LocalSecurity,passwordHash,verifyPassword,type Principal} from './local-security.js';
import {assertTaskCapacity} from './task-capacity.js';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
type Upload={id:string;owner:string;client_id:string;name:string;size:number;received:number;state:string;options:string;stage:string;output:string|null;media_id:string|null;error:string|null};
export type LanActionTools={execute:(id:string,stamp:string,input:any)=>Promise<any>;validateDirectory:(directory:string)=>Promise<string>;notify:()=>void};
export type SharedMotion={id:string;fingerprint:string;videoId?:string;videoFingerprint?:string};
export class LanActions{
 private locks=new Set<string>();private closed=false;
 constructor(private db:LuminaDatabase,private security:LocalSecurity,private tools:LanActionTools){
  db.exec(`CREATE TABLE IF NOT EXISTS lan_uploads(id TEXT PRIMARY KEY,owner TEXT NOT NULL,client_id TEXT NOT NULL,name TEXT NOT NULL,size INTEGER NOT NULL,received INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'receiving',options TEXT NOT NULL,stage TEXT NOT NULL,output TEXT,media_id TEXT,error TEXT,UNIQUE(owner,client_id));CREATE TABLE IF NOT EXISTS lan_shares(id TEXT PRIMARY KEY,owner TEXT NOT NULL,stamp TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,media_json TEXT NOT NULL,download INTEGER NOT NULL,expires INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0);`);
  if(!(db.prepare('PRAGMA table_info(lan_shares)').all() as {name:string}[]).some(row=>row.name==='watermark_json'))db.exec('ALTER TABLE lan_shares ADD COLUMN watermark_json TEXT');
  if(!(db.prepare('PRAGMA table_info(lan_shares)').all() as {name:string}[]).some(row=>row.name==='live_json'))db.exec('ALTER TABLE lan_shares ADD COLUMN live_json TEXT');
  if(!(db.prepare('PRAGMA table_info(lan_shares)').all() as {name:string}[]).some(row=>row.name==='public_scope'))db.exec("ALTER TABLE lan_shares ADD COLUMN public_scope TEXT NOT NULL DEFAULT ''");
  db.prepare("UPDATE tasks SET status='paused' WHERE kind='lan-upload' AND status IN('running','queued')").run();db.prepare("UPDATE lan_uploads SET state='paused' WHERE state='publishing'").run();
 }
 close(){this.closed=true;}
 settings(){const row=this.db.prepare("SELECT value_json AS value FROM settings WHERE key='lan-write-preferences'").get() as {value:string}|undefined;return {directory:'',reviewMembers:true,maxMB:2048,...row?JSON.parse(row.value):{}} as {directory:string;reviewMembers:boolean;maxMB:number};}
 async configure(input:unknown){this.security.requireAdmin();const value=lanWriteSettingsSchema.parse(input);value.directory=await this.tools.validateDirectory(value.directory);await mkdir(value.directory,{recursive:true});this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('lan-write-preferences',?)").run(JSON.stringify(value));return this.settings();}
 private actor(id:string,stamp:string,action:(actor:Principal)=>Promise<any>){if(this.closed)throw Error('服务已关闭');return this.security.withLanAccount(id,stamp,()=>action(this.security.principal()));}
 private require(actor:Principal,key:'upload'|'editTags'|'editAlbums'|'deleteMedia'|'download'|'export'){this.security.requireCapability(actor,key);}
 capabilities(actor:Principal){return {
  manageAlbumTree:actor.role==='admin',
  createAlbums:actor.role==='admin'||actor.permissions.editAlbums&&accountAlbumPolicy(this.db,actor.id).mode!=='selected',
  uploadOwner:hash(actor.id),upload:actor.role==='admin'||actor.permissions.upload,editTags:actor.role==='admin'||actor.permissions.editTags,editAlbums:actor.role==='admin'||actor.permissions.editAlbums,deleteMedia:actor.role==='admin'||actor.permissions.deleteMedia,download:actor.role==='admin'||actor.permissions.download&&actor.permissions.export,admin:actor.role==='admin',uploadConfigured:Boolean(this.settings().directory)};}
 async permissions(id:string,stamp:string){return this.actor(id,stamp,async actor=>this.capabilities(actor));}
 private row(id:string){const value=this.db.prepare('SELECT * FROM lan_uploads WHERE id=?').get(id) as Upload|undefined;if(!value)throw Error('上传任务不存在');return value;}
 private dto(row:Upload){return {id:row.id,name:row.name,size:row.size,received:row.received,state:row.state,mediaId:row.media_id,error:row.error};}
 private checkScope(actor:Principal,reader:AccountReader,options:{albumId?:string;tags:string[][]}){this.require(actor,'upload');if(actor.role!=='admin'&&accountAlbumPolicy(this.db,actor.id).mode==='selected'&&!options.albumId)throw Error('请为此账号选择有权访问的目标相册');if(options.albumId){reader.assertAlbum(options.albumId);if(this.db.prepare('SELECT 1 FROM smart_albums WHERE album_id=?').get(options.albumId)||this.db.prepare('SELECT 1 FROM albums WHERE id=? AND is_folder=1').get(options.albumId))throw Error('请选择普通相册');}for(const tags of options.tags)validateTagPath(reader.db,tags.at(-1)!,tags);}
 async list(id:string,stamp:string){return this.actor(id,stamp,async actor=>({items:(this.db.prepare(`SELECT * FROM lan_uploads ${actor.role==='admin'?'':'WHERE owner=?'} ORDER BY CASE WHEN state IN('receiving','paused','review','publishing','failed') THEN 0 ELSE 1 END,rowid DESC LIMIT 200`).all(...actor.role==='admin'?[]:[id]) as Upload[]).map(row=>this.dto(row))}));}
 async begin(id:string,stamp:string,input:unknown,reader:AccountReader){return this.actor(id,stamp,async actor=>{
  const options=lanUploadSchema.parse(input),settings=this.settings();this.checkScope(actor,reader,options);if(!settings.directory)throw Error('请先在电脑的局域网设置中选择手机上传目录');if(options.size>settings.maxMB*1024**2||mediaKindFromPath(options.name)==='unknown')throw Error('文件格式不支持，或超过管理员设置的大小限制');
  const previous=this.db.prepare('SELECT * FROM lan_uploads WHERE owner=? AND client_id=?').get(id,options.clientId) as Upload|undefined;if(previous){if(previous.name!==options.name||previous.size!==options.size||previous.options!==JSON.stringify(options))throw Error('上传标识已被其他文件使用');return this.dto(previous);}
  if((this.db.prepare("SELECT COUNT(*) AS n FROM lan_uploads WHERE state IN('receiving','paused','review','publishing','failed')").get() as {n:number}).n>=100)throw Error('待处理上传已满，请先清理或审核');
  const directory=await this.tools.validateDirectory(settings.directory),stage=path.join(directory,'.lumina-lan-inbox');await mkdir(stage,{recursive:true});const info=await lstat(stage);if(info.isSymbolicLink()||!info.isDirectory())throw Error('上传暂存目录无效');
  const token=randomUUID();this.db.transaction(()=>{assertTaskCapacity(this.db);this.db.prepare('INSERT INTO lan_uploads(id,owner,client_id,name,size,options,stage) VALUES(?,?,?,?,?,?,?)').run(token,id,options.clientId,options.name,options.size,JSON.stringify(options),path.join(stage,token+'.part'));this.db.prepare("INSERT INTO tasks(id,kind,status,total,payload_json) VALUES(?,'lan-upload','running',?,?)").run(token,options.size,JSON.stringify({info:{action:'手机上传',snapshotVersion:1},options:{fileName:options.name}}));})();this.tools.notify();return this.dto(this.row(token));
 });}
 async controlForOwner(id:string,stamp:string,token:string,action:string){return this.actor(id,stamp,()=>this.control(token,action));}
 async control(token:string,action:string){const actor=this.security.principal(),row=this.row(token);if(actor.role!=='admin'&&row.owner!==actor.id)throw Error('只能管理自己的上传');if(this.locks.has(token))throw Error('正在结束当前分块，请稍后重试');if(['completed','rejected','cancelled'].includes(row.state))throw Error('此上传已结束');if(action==='cancel'){await unlink(row.stage).catch(error=>{if(error.code!=='ENOENT')throw error;});this.db.prepare("UPDATE lan_uploads SET state='cancelled' WHERE id=?").run(token);this.db.prepare("UPDATE tasks SET status='cancelled' WHERE id=?").run(token);}else if(action==='pause'){this.db.prepare("UPDATE lan_uploads SET state='paused' WHERE id=? AND state='receiving'").run(token);this.db.prepare("UPDATE tasks SET status='paused' WHERE id=?").run(token);}else throw Error('请在手机重新选择原文件继续上传，已完整上传的文件可在审核列表入库');this.tools.notify();return {ok:true};}
 async chunk(id:string,stamp:string,token:string,offset:number,bytes:Buffer){return this.actor(id,stamp,async actor=>{this.require(actor,'upload');const row=this.row(token);if(row.owner!==id||row.state!=='receiving'&&row.state!=='paused')throw Error('上传状态已变化');if(this.locks.has(token))throw Error('该文件正在写入，请稍候');if(!Number.isSafeInteger(offset)||offset<0||bytes.length<1||bytes.length>1024**2||offset+bytes.length>row.size)throw Error('上传分块无效');assertTaskCapacity(this.db,token);this.locks.add(token);try{
  await this.tools.validateDirectory(path.dirname(row.stage));const handle=await open(row.stage,'a+');try{const info=await handle.stat();if(!info.isFile())throw Error('上传暂存文件无效');if(offset<row.received&&offset+bytes.length<=row.received){const old=Buffer.alloc(bytes.length);await handle.read(old,0,old.length,offset);if(!old.equals(bytes))throw Error('已上传分块内容不一致');return this.dto(row);}if(offset!==row.received)throw Error('上传进度已变化，请重新读取进度');if(info.size!==row.received)await handle.truncate(row.received);await handle.writeFile(bytes);await handle.sync();this.security.assertCurrent(actor);this.db.prepare("UPDATE lan_uploads SET received=received+?,state='receiving',error=NULL WHERE id=?").run(bytes.length,token);this.db.prepare("UPDATE tasks SET status='running',processed=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(row.received+bytes.length,token);return this.dto(this.row(token));}finally{await handle.close();}
 }finally{this.locks.delete(token);this.tools.notify();}});}
 async complete(id:string,stamp:string,token:string,reader:AccountReader){return this.actor(id,stamp,async actor=>{const row=this.row(token);if(row.owner!==id)throw Error('只能提交自己的上传');if(['completed','review'].includes(row.state))return this.dto(row);this.checkScope(actor,reader,JSON.parse(row.options));if(row.received!==row.size)throw Error('文件尚未上传完整');if(actor.role!=='admin'&&this.settings().reviewMembers){this.db.prepare("UPDATE lan_uploads SET state='review' WHERE id=?").run(token);this.db.prepare("UPDATE tasks SET status='paused',error_message='等待管理员审核' WHERE id=?").run(token);this.tools.notify();return this.dto(this.row(token));}return this.publish(actor,reader,row);});}
 async review(id:string,stamp:string,token:string,approve:boolean,reader:AccountReader){return this.actor(id,stamp,async actor=>{if(actor.role!=='admin')throw Error('此操作仅管理员可用');const row=this.row(token);if(approve)return this.publish(actor,reader,row);if(row.state==='completed')throw Error('已入库文件不能拒绝，请使用媒体删除');if(this.locks.has(token))throw Error('上传正在处理中');await unlink(row.stage).catch(error=>{if(error.code!=='ENOENT')throw error;});this.db.prepare("UPDATE lan_uploads SET state='rejected',error=NULL WHERE id=?").run(token);this.db.prepare("UPDATE tasks SET status='cancelled' WHERE id=?").run(token);this.security.audit(actor,'lan.upload.reject','success',{id:token});this.tools.notify();return this.dto(this.row(token));});}
 private async publish(actor:Principal,reader:AccountReader,row:Upload){if(row.state==='completed')return this.dto(row);if(row.received!==row.size||!['review','receiving','paused','failed'].includes(row.state))throw Error('上传状态不允许入库');if(this.locks.has(row.id))throw Error('文件正在入库，请稍候');this.locks.add(row.id);try{
  const options=JSON.parse(row.options),directory=await this.tools.validateDirectory(path.dirname(path.dirname(row.stage)));this.checkScope(actor,reader,options);assertTaskCapacity(this.db,row.id);this.db.prepare("UPDATE lan_uploads SET state='publishing',error=NULL WHERE id=?").run(row.id);this.db.prepare("UPDATE tasks SET status='running' WHERE id=?").run(row.id);this.tools.notify();
  if(!row.output){const parsed=path.parse(row.name);for(let n=0;n<10000;n++){const file=path.join(directory,parsed.name+(n?' ('+n+')':'')+parsed.ext);try{await link(row.stage,file);row.output=file;this.db.prepare('UPDATE lan_uploads SET output=? WHERE id=?').run(file,row.id);break;}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;const [source,target]=await Promise.all([lstat(row.stage),lstat(file)]);if(!target.isSymbolicLink()&&source.dev===target.dev&&source.ino===target.ino&&source.size===target.size){row.output=file;this.db.prepare('UPDATE lan_uploads SET output=? WHERE id=?').run(file,row.id);break;}}}}if(!row.output)throw Error('同名文件过多');if((await stat(row.output)).size!==row.size)throw Error('上传文件校验失败');this.security.assertCurrent(actor);
  let root=listLibraryRoots(this.db).filter(value=>value.enabled&&!(path.relative(value.absolutePath,directory).startsWith('..')||path.isAbsolute(path.relative(value.absolutePath,directory)))).sort((a,b)=>b.absolutePath.length-a.absolutePath.length)[0];root??=addLibraryRoot(this.db,directory);const result=await scanDirectory(this.db,root.absolutePath,{rootId:root.id,changedPaths:[row.output],notify:this.tools.notify});const media=this.db.prepare('SELECT id FROM media WHERE absolute_path=?').get(row.output) as {id:string}|undefined;if(!media||result.task.status==='failed')throw Error('文件已保存，索引失败，可重试入库');
  // The approved target album and tags are applied as the current reviewer.
  if(options.albumId){this.security.assertCurrent(actor);reader.assertAlbum(options.albumId);addMediaToAlbum(this.db,options.albumId,[media.id]);}
  for(const ids of options.tags){const tag=this.db.prepare('SELECT name FROM tags WHERE id=?').get(ids.at(-1)) as {name:string};await this.tools.execute(actor.id,actor.id==='local'?'local':`${actor.authVersion}:${actor.version}`,{type:'media.addTag',id:media.id,tagName:tag.name,pathIds:ids});}
  this.db.prepare("UPDATE lan_uploads SET state='completed',media_id=?,error=NULL WHERE id=?").run(media.id,row.id);this.db.prepare("UPDATE tasks SET status='completed',processed=total,error_message=NULL WHERE id=?").run(row.id);await unlink(row.stage).catch(()=>{});this.security.audit(actor,'lan.upload.complete','success',{id:row.id,owner:row.owner,mediaId:media.id});return this.dto(this.row(row.id));
 }catch(error){this.db.prepare("UPDATE lan_uploads SET state='failed',error=? WHERE id=?").run('入库未完成，请检查目录和权限后重试',row.id);this.db.prepare("UPDATE tasks SET status='failed',error_message=? WHERE id=?").run('手机上传入库未完成，可在手机上传列表重试',row.id);throw error;}finally{this.locks.delete(row.id);this.tools.notify();}}
 async mutate(id:string,stamp:string,input:unknown,reader:AccountReader){return this.actor(id,stamp,async actor=>{const command=lanEditSchema.parse(input);if(command.type==='albums.create'||command.type==='albums.update'||command.type==='albums.move'||command.type==='albums.delete'||command.type==='albums.deletePreview'||command.type==='albums.setCover'){
   this.require(actor,'editAlbums');
   const admin=actor.role==='admin';
   const execute=(value:unknown)=>this.tools.execute(id,stamp,value);
   if(command.type==='albums.create'&&!this.capabilities(actor).createAlbums)throw Error('此账号只能整理获授权的已有相册');
   const revision=queryRevision(this.db);
   const catalog=await mobileAlbums(this.db,reader);
   this.security.assertCurrent(actor);
   if(!reader.db.open||revision!==queryRevision(this.db))throw Error('图库内容已变化，请重试');
   const editable=new Map(catalog.items.filter(a=>!a.navigationOnly).map(a=>[a.id,a]));
   if((command.type==='albums.create'||command.type==='albums.move')&&command.parentId){
    const parent=editable.get(command.parentId);
    if(!admin||!parent||parent.kind==='smart')throw Error('请选择有效的相册文件夹或普通相册');
   }
   if(command.type==='albums.create'){
    const result=await execute(command.parentId?{...command,type:'albums.edit'}:{type:'albums.create',name:command.name,description:command.description});
    this.tools.notify();return {id:result.id};
   }
   const album=editable.get(command.id);
   if(!album)throw Error('相册不可访问，请刷新后重试');
   if(command.type==='albums.update'||command.type==='albums.setCover'){
    if(command.type==='albums.setCover'){
     if(album.kind==='folder')throw Error('请从当前相册内选择可见的媒体作为封面');
     if(command.mediaId)reader.assertMedia([command.mediaId]);
    }
    await execute(command);this.tools.notify();return {ok:true};
   }
   if(!admin)throw Error('此操作仅管理员可用');
   const plan=albumDeletionPreview(this.db,command.id);
   if(!plan.total||plan.albums.some(row=>!editable.has(row.id)))throw Error('此相册包含手机端不可管理的内容，请在电脑上操作');
   if(command.type==='albums.move'){
    if(album.managed)throw Error('目录相册的层级由原目录管理');
    return execute(command);
   }
   if(command.type==='albums.deletePreview')return {total:plan.total,revision:plan.revision,children:plan.albums.filter(a=>a.id!==command.id).map(a=>a.name)};
   if(command.revision!==plan.revision)throw Error('相册层级已变化，请重新确认');
   await execute({type:'albums.delete',id:command.id,revision:plan.revision,deleteMedia:false});return {ok:true};
  }
  reader.assertMedia('mediaIds' in command?command.mediaIds:[command.id]);
  if(command.type==='media.commonTags'||command.type==='media.batchTag'){
   this.require(actor,'editTags');
   const common=()=>mediaTagAssignments(reader.db,command.mediaIds).filter(tag=>tag.pathIds&&!tag.inherited&&!tag.coveredByDescendants&&tag.count===command.mediaIds.length);
   if(command.type==='media.commonTags')return {items:common().map(tag=>({name:tag.path,path:tag.pathIds}))};
   const tagId=command.pathIds.at(-1)!;
   validateTagPath(reader.db,tagId,command.pathIds);
   const tag=reader.db.prepare('SELECT name FROM tags WHERE id=?').get(tagId) as {name:string}|undefined;
   if(!tag)throw Error('标签不存在');
   if(command.action==='remove'&&!common().some(row=>row.key===JSON.stringify(command.pathIds)))throw Error('只能批量移除所有选中媒体共有的标签路径');
   const job=await this.tools.execute(id,stamp,{type:'jobs.start',kind:'tags',mediaIds:command.mediaIds,pathIds:command.pathIds,tagName:tag.name,tagAction:command.action});
   return {id:job.id};
  }
  if(command.type==='jobs.start'){
   this.require(actor,'deleteMedia');
   const ids=new Set(command.mediaIds);
   const paired=this.db.prepare(`SELECT lc.companion_id AS id FROM live_photo_cache lc
    JOIN media p ON p.id=lc.media_id AND lc.fingerprint=('v2:'||p.fingerprint)
    JOIN media v ON v.id=lc.companion_id AND lc.companion_fingerprint=v.fingerprint
    WHERE p.kind='photo' AND v.kind='video' AND p.id IN(SELECT value FROM json_each(?))`).all(JSON.stringify(command.mediaIds)) as {id:string}[];
   for(const video of paired)ids.add(video.id);
   reader.assertMedia([...ids]);command.mediaIds=[...ids];
  }
  if(command.type==='albums.addMedia'||command.type==='albums.removeMedia')reader.assertAlbum(command.id);if('pathIds' in command)validateTagPath(reader.db,command.pathIds.at(-1)!,command.pathIds);const result=await this.tools.execute(id,stamp,command);return command.type==='jobs.start'?{id:result.id}:{ok:true};});}
 async createShare(id:string,stamp:string,input:unknown,reader:AccountReader,scope='',motion?:(photoId:string)=>Promise<SharedMotion>){
  return this.actor(id,stamp,async actor=>{
   this.require(actor,'download');this.require(actor,'export');
   const options=lanShareSchema.parse(input);
   reader.assertMedia(options.mediaIds,true);
   if(options.includeLive&&(options.mediaIds.length!==1||options.watermark||!motion))throw Error('实况分享仅支持单张无水印照片');
   const live=options.includeLive?await motion!(options.mediaIds[0]!):undefined;
   const secret=randomUUID()+randomUUID(),password=await this.security.exclusive(()=>passwordHash(options.password));
   this.security.assertCurrent(actor);
   reader.assertMedia(live?.videoId?[...options.mediaIds,live.videoId]:options.mediaIds,true);
   const key=randomUUID();
   this.db.prepare('INSERT INTO lan_shares(id,owner,stamp,token_hash,password_hash,media_json,download,expires,watermark_json,public_scope,live_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(key,id,stamp,hash(secret),password,JSON.stringify([...new Set(options.mediaIds)]),Number(options.download),Date.now()+options.hours*3600000,options.watermark?JSON.stringify(options.watermark):null,scope,live?JSON.stringify(live):null);
   this.security.audit(actor,'lan.share.create','success',{id:key,count:options.mediaIds.length,includeLive:Boolean(live)});
   return {id:key,secret};
  });
 }
 async shares(id:string,stamp:string,scope=''){return this.actor(id,stamp,async()=>({items:this.db.prepare('SELECT id,expires,download,revoked FROM lan_shares WHERE owner=? AND public_scope=? ORDER BY rowid DESC LIMIT 100').all(id,scope)}));}
 async revokeShare(id:string,stamp:string,key:string,scope=''){return this.actor(id,stamp,async actor=>{this.db.prepare('UPDATE lan_shares SET revoked=1 WHERE id=? AND owner=? AND public_scope=?').run(key,id,scope);this.security.audit(actor,'lan.share.revoke','success',{id:key});return {ok:true};});}
 private shareAttempts=new Map<string,{count:number;until:number}>();
 private shareVerifying=false;
 async unlockShare(secret:string,password:string,address:string,scope=''){if(this.shareVerifying)throw Error('正在验证分享口令，请稍后重试');this.shareVerifying=true;try{if(secret.length>100||password.length>128)throw Error('分享口令无效');const key=scope?scope+':'+hash(secret):address,limit=this.shareAttempts.get(key);if(limit&&limit.until>Date.now()&&limit.count>=5)throw Error('尝试过多，请在5分钟后重试');const row=this.db.prepare('SELECT * FROM lan_shares WHERE token_hash=? AND public_scope=? AND revoked=0 AND expires>?').get(hash(secret),scope,Date.now()) as any;if(!row||!await verifyPassword(password,row.password_hash)){this.shareAttempts.set(key,{count:(limit&&limit.until>Date.now()?limit.count:0)+1,until:Date.now()+300000});if(this.shareAttempts.size>1000)this.shareAttempts.delete(this.shareAttempts.keys().next().value!);throw Error('分享不存在、已过期或口令错误');}this.shareAttempts.delete(key);await this.actor(row.owner,row.stamp,async actor=>{this.require(actor,'download');this.require(actor,'export');});return {id:row.id,owner:row.owner,stamp:row.stamp,mediaIds:JSON.parse(row.media_json) as string[],live:row.live_json&&!row.watermark_json?JSON.parse(row.live_json) as SharedMotion:undefined,download:Boolean(row.download),expires:row.expires};}finally{this.shareVerifying=false;}}
 shareWatermark(id:string){const row=this.db.prepare('SELECT watermark_json AS value FROM lan_shares WHERE id=? AND revoked=0 AND expires>?').get(id,Date.now()) as {value:string|null}|undefined;return row?.value?watermarkSchema.parse(JSON.parse(row.value)):undefined;}
 shareValid(id:string){return Boolean(this.db.prepare('SELECT 1 FROM lan_shares WHERE id=? AND revoked=0 AND expires>?').get(id,Date.now()));}
 revision(){return queryRevision(this.db);}
}
