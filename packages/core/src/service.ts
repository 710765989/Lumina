import {ShareRenders} from './share-renders.js';
import {lanCommandSchema,publicAccessCommandSchema} from '@lumina/contracts';
import {LanSharing} from './lan-sharing.js';
import {changeMediaAvailability} from '@lumina/storage';
import {ordinaryAlbumTagPaths} from '@lumina/storage';
import {traceUser4,diagnosticAsync,diagnosticStep} from './account-diagnostics.js';
import {albumCatalogHiding,setAlbumParent} from '@lumina/storage';
import {setDirectoryHidden,directoryHiddenSql} from '@lumina/storage';
import {LivePhotos} from './live-photo.js';
import {existingDirectoryAlbums,managedAlbumPrivacyScope} from './directory-album-visibility.js';
import {livePhotoRevision,queryRevision,albumCatalogVisibility,tagCatalog} from '@lumina/storage';
import {albumPrivacyMap,albumPrivacyScope,setAlbumHidden,albumHiddenSql,albumSubtree} from '@lumina/storage';
import {Vault} from './vault.js';
import {SecurityRecovery,exportAudit} from './security-recovery.js';
import {m3SecurityCommandSchema} from '@lumina/contracts';
import {JapaneseReadings} from './japanese-readings.js';
import {LocalSecurity} from './local-security.js';
import {AccountAccess} from './account-access.js';
import {securityCommandSchema} from '@lumina/contracts';
import {DatabaseLocation} from './database-location.js';
import {LibraryBackups} from './library-backup.js';
import {TaskHistory} from './task-history.js';
import {dataProtectionCommandSchema} from '@lumina/contracts';
import {hiddenReasons,tagHiddenSql} from '@lumina/storage';
import {rememberCache,forgetCache} from './cache-inventory.js';
import {CacheLocation,configuredCacheRoot} from './cache-location.js';
import {MediaImports} from './media-import.js';
import {DirectoryImports} from './directory-import.js';
import {rm} from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {
  libraryCommandSchema,
  organizationCommandSchema,
  type LibraryCommand,
} from '@lumina/contracts';
import {
  addLibraryRoot,
  addTagToMedia,
  addMediaToAlbum,
  createAlbum,
  createTag,
  deleteAlbum,albumDeletionPreview,albumMediaIds,
  deleteTag,
  getAlbum,
  getMediaById,getMediaByIds,
  hideMedia,
  listAlbumMedia,
  listAlbums,
  listLibraryRoots,rootMediaIds,directoryConfiguration,mediaCardTags,
  listMedia,
  getMediaStats,
  removeLibraryRoot,
  removeTagFromMedia,
  removeMediaFromAlbum,removeAlbumItems,
  removeMediaFromIndex,
  searchMedia,
  libraryFormats,
  searchMediaStats,mediaTimeline,
  searchMediaIds,searchPlaybackIds,
  albumMemberIds,
  tagMediaIds,
  setAlbumCover,
  setLibraryRootEnabled,
  setMediaTags,
  listTags,
  renameTag,
  reparentTag, setTagParents, addTagReference, removeTagReference, refreshMediaStats,
  listTagMedia,
  listMediaTags,
  listTasks,
  albumRule,
  reconcileCover, reconcileAllCovers, findTag,
  tagDetails,
  albumSummary,
  rawMedia,
  settings,
  updateMetadata,
  type LuminaDatabase,
  unhideMedia,
  updateAlbum,
} from '@lumina/storage';
import {BrowserVideo} from './browser-video.js';
import {imageColorInfo} from './hdr.js';
import { addAndScanLibraryRoot, generateMediaThumbnail, getCachedThumbnail, getHealth, scanDirectory,scanIsActive } from './index.js';
import { OrganizationService } from './organization-service.js';
import { RootWatcher } from './root-watcher.js';
import {WindowsHiddenAttributes} from './windows-hidden-worker.js';
import path from 'node:path';

export class LibraryService {
  readonly lan:LanSharing;
  readonly livePhotos:LivePhotos;readonly vault:Vault;readonly recovery:SecurityRecovery;readonly security:LocalSecurity;readonly accountAccess:AccountAccess;
  readonly databaseLocation:DatabaseLocation;readonly backups:LibraryBackups;readonly history:TaskHistory;
  readonly organization: OrganizationService;
  private japanese=new JapaneseReadings();
  readonly watcher: RootWatcher;readonly directories:DirectoryImports;readonly imports:MediaImports;readonly cacheLocation:CacheLocation;private cacheOperations=0;
  private notify: () => void;
  private windowsAttributes=new WindowsHiddenAttributes();private windowsTimer?:ReturnType<typeof setTimeout>;private windowsJob?:string;private closed=false;
  private maintenance=false;
  private diagnosticSink?: (event:import('@lumina/contracts').User4DiagnosticEvent)=>void;
  private scheduleWindowsSync(){if(this.maintenance||this.closed||!this.db.open||this.windowsTimer)return;this.windowsTimer=setTimeout(()=>{this.windowsTimer=undefined;void this.flushWindowsSync().catch(()=>{});},150);this.windowsTimer.unref();}
  private windowsFlush?:Promise<string|undefined>;
  private flushWindowsSync():Promise<string|undefined>{
    if(this.windowsFlush)return this.windowsFlush;
    const work=this.flushWindowsSyncNow();this.windowsFlush=work;
    return work.finally(()=>{if(this.windowsFlush===work)this.windowsFlush=undefined;});
  }
  private async flushWindowsSyncNow(){
    if(this.closed||!this.db.open||this.backups?.locked)return undefined;
    if(!this.db.prepare('SELECT 1 FROM windows_visibility_queue LIMIT 1').get())return undefined;
    // Tag bookkeeping may enqueue a file whose effective hidden state did not
    // change. Do not create a file-processing task for these no-op candidates.
    const desired=settings(this.db).syncHidden?`(EXISTS(SELECT 1 FROM hidden_media h WHERE h.media_id=m.id) OR ${tagHiddenSql()} OR ${albumHiddenSql()} OR ${directoryHiddenSql()})`:'0';
    const tracked=`EXISTS(SELECT 1 FROM media_details d WHERE d.media_id=m.id AND json_type(d.metadata_json,'$.windowsHiddenOriginal') IN('true','false'))`;
    const targets=Object.fromEntries((this.db.prepare(`SELECT m.id,(${desired}) AS hidden FROM windows_visibility_queue q JOIN media m ON m.id=q.media_id`).all() as {id:string;hidden:number}[]).map(row=>[row.id,Boolean(row.hidden)]));
    const effectiveTargets=await this.organization.jobs.supersedeWindowsSync(targets);
    if(Object.keys(effectiveTargets).length!==Object.keys(targets).length)
      this.db.prepare("DELETE FROM windows_visibility_queue WHERE media_id NOT IN (SELECT key FROM json_each(?))").run(JSON.stringify(effectiveTargets));
    if(this.closed||!this.db.open)return undefined;
    if(this.windowsJob){if(this.organization.jobs.isActive(this.windowsJob))return this.windowsJob;this.windowsJob=undefined;}

    this.db.prepare(`DELETE FROM windows_visibility_queue WHERE EXISTS(SELECT 1 FROM media m WHERE m.id=windows_visibility_queue.media_id AND (${desired})=(${tracked}))`).run();
    const rows=this.db.prepare('SELECT media_id AS id FROM windows_visibility_queue LIMIT 1000').all() as {id:string}[];if(!rows.length)return undefined;
    const ids=rows.map(row=>row.id);const task=this.organization.jobs.start(organizationCommandSchema.parse({type:'jobs.start',kind:'visibility',syncOnly:true,includeHidden:true,mediaIds:ids,hidden:effectiveTargets[ids[0]!]??true}) as any,{windowsTargets:Object.fromEntries(ids.map(id=>[id,effectiveTargets[id]!]))});this.windowsJob=task.id;
    this.db.prepare('DELETE FROM windows_visibility_queue WHERE media_id IN(SELECT value FROM json_each(?))').run(JSON.stringify(ids));return task.id;
  }
  private async syncWindowsVisibility(id:string,signal?:AbortSignal){
    signal?.throwIfAborted();
    const media=rawMedia(this.db,id);if(!media)return;if(this.db.prepare('SELECT 1 FROM trash_entries WHERE media_id=?').get(id))return;
    const hidden=Boolean(settings(this.db).syncHidden&&this.db.prepare(`SELECT m.id FROM media m WHERE m.id=? AND (EXISTS(SELECT 1 FROM hidden_media h WHERE h.media_id=m.id) OR ${tagHiddenSql()} OR ${albumHiddenSql()} OR ${directoryHiddenSql()})`).get(id));
    const original=media.metadata.windowsHiddenOriginal;
    if(hidden){if(typeof original!=='boolean'){const attributes=await this.windowsAttributes.request(media.absolutePath,undefined,signal);signal?.throwIfAborted();updateMetadata(this.db,id,{windowsHiddenOriginal:Boolean(attributes&2)});if(attributes&2)return;}signal?.throwIfAborted();await this.windowsAttributes.request(media.absolutePath,true,signal);}
    else if(typeof original==='boolean'){await this.windowsAttributes.request(media.absolutePath,original,signal);signal?.throwIfAborted();updateMetadata(this.db,id,{windowsHiddenOriginal:null});}
  }
  private thumbnailBatch?:{id:string;lastAt:number;width?:number;height?:number};
  private thumbnailRequests=new Map<string,Promise<any>>();
  private thumbnailLookups=new Map<string,Promise<any>>();
  private thumbnailFailures=new Map<string,{at:number;error:unknown}>();
  private thumbnailTaskIds=new Map<string,string>();
  constructor(private readonly db: LuminaDatabase, private thumbnailCacheRoot?: string, options: { profileDatabase?:string;mobileAssetRoot?:string;diagnosticSink?:(event:import('@lumina/contracts').User4DiagnosticEvent)=>void;defaultCacheRoot?:string;defaultVaultRoot?:string;notify?: () => void;securityNotify?:()=>void;vaultNotify?:(change:import('@lumina/contracts').VaultChange)=>void;maintenanceOnly?:boolean; systemTrash?: (file: string) => Promise<void> } = {}) {
    this.diagnosticSink=options.diagnosticSink;this.maintenance=Boolean(options.maintenanceOnly);thumbnailCacheRoot=configuredCacheRoot(db,thumbnailCacheRoot,options.defaultCacheRoot);this.thumbnailCacheRoot=thumbnailCacheRoot;
    this.organization = new OrganizationService(db, thumbnailCacheRoot, ()=>this.notify?.(), options.systemTrash,(id,hidden,tagIds,syncOnly,signal)=>syncOnly?this.syncWindowsVisibility(id,signal):this.handle({type:hidden?'media.hide':'media.unhide',id,tagIds}),id=>[...this.thumbnailRequests.keys()].some(key=>key.startsWith(id+'/')));
    this.notify=()=>{options.notify?.();this.scheduleWindowsSync();}; this.watcher = new RootWatcher(db, this.notify,thumbnailCacheRoot?[thumbnailCacheRoot]:[]);this.directories=new DirectoryImports(db,this.notify,()=>this.watcher.sync());this.imports=new MediaImports(db,this.notify,()=>this.watcher.sync(),thumbnailCacheRoot);this.watcher.ignoreChanges(file=>this.imports.isWriting(file)||Boolean(this.vault?.isWriting(file))||this.organization.recycle.ignoresMissingOriginal(file));
    this.cacheLocation=new CacheLocation(db,thumbnailCacheRoot,options.defaultCacheRoot??thumbnailCacheRoot,this.notify,async(signal)=>{
      await this.lan?.pauseRenderMedia();
      await this.organization.cacheCleanup.suspend();
      try{while(this.cacheOperations || this.thumbnailRequests.size || this.organization.storage.hasActive() || this.organization.compatibility.hasActive()){signal.throwIfAborted();await new Promise(resolve=>setTimeout(resolve,25));}signal.throwIfAborted();}catch(error){this.organization.cacheCleanup.resume();throw error;}
    },root=>{this.thumbnailCacheRoot=root;this.thumbnailBatch=undefined;this.organization.setCacheRoot(root);this.imports.setCacheRoot(root);this.watcher.setIgnored([root]);},()=>this.organization.cacheCleanup.resume(),()=>[this.vault?.location.directory??'']);
    this.scheduleWindowsSync();
    this.history=new TaskHistory(db,id=>this.historyTaskActive(id),this.notify);
    this.backups=new LibraryBackups(db,()=>!this.cacheOperations&&!this.thumbnailRequests.size&&!this.history.settings().busy&&!this.cacheLocation.settings().moving&&!(this.db.prepare('SELECT id,status FROM tasks').all() as {id:string;status:string}[]).some(task=>['running','queued'].includes(task.status)||this.historyTaskActive(task.id)),this.notify);
    this.security=new LocalSecurity(db,this.notify,()=>!this.cacheOperations&&!this.thumbnailRequests.size&&!this.history.settings().busy&&!this.cacheLocation.settings().moving&&!(this.db.prepare('SELECT id,status FROM tasks').all() as {id:string;status:string}[]).some(task=>['running','queued'].includes(task.status)||this.historyTaskActive(task.id)),()=>{this.vault?.lock();this.accountAccess?.close();this.lan?.publicAccess.accountChanged();this.lan?.revalidate();this.playbackList=undefined;this.livePhotos?.clear();this.indexReadCache?.clear();this.thumbnailBatch=undefined;this.organization.compatibility.pauseAll();options.securityNotify?.();});
    this.accountAccess=new AccountAccess(db,this.security);
    const securityIdle=()=>!this.cacheOperations&&!this.thumbnailRequests.size&&!this.cacheLocation.settings().moving&&!this.history.settings().busy&&!(this.db.prepare("SELECT 1 FROM tasks WHERE status IN('running','queued') LIMIT 1").get());
    this.recovery=new SecurityRecovery(db,this.security,securityIdle);
    const database=(db.pragma('database_list') as {name:string;file:string}[]).find(row=>row.name==='main')?.file;
    const profile=options.profileDatabase||database||path.resolve('data/lumina.db');
    this.vault=new Vault(db,path.join(path.dirname(profile),'vault'),this.security,this.notify,()=>options.securityNotify?.(),securityIdle,async id=>{try{return (await this.handleTrusted({type:'media.thumbnail',id}) as {cachePath:string}).cachePath;}catch{return undefined;}},async media=>{await this.lan?.pauseRenderMedia(media.id);this.organization.cacheCleanup.enqueue(media);await this.organization.cacheCleanup.flushMedia(media.id);if(db.prepare('SELECT 1 FROM settings WHERE key=?').get('cache-cleanup:'+media.id))throw new Error('部分明文缓存仍被占用，请关闭预览后继续移入');},undefined,change=>{if(options.vaultNotify)options.vaultNotify(change);else options.securityNotify?.();},options.defaultVaultRoot);
    this.livePhotos=new LivePhotos(db,id=>{const actor=this.security.principal();this.accountAccess.authorize(actor,{type:'media.filePath',id});this.thumbnailMedia(id);});
    const browserVideo=new BrowserVideo(db,()=>this.thumbnailCacheRoot);
    this.lan=new LanSharing(db,this.security,options.mobileAssetRoot??path.join(path.dirname(process.argv[1]??''),'mobile'),async(id,kind)=>{const result=await this.handleTrusted(kind==='preview'||kind==='preview-full'?{type:'media.previewPath',id,network:kind==='preview',fullSize:kind==='preview-full'}:kind==='original'?{type:'media.filePath',id}:{type:kind==='thumbnail'?'media.thumbnail':'media.filePath',id}) as {cachePath?:string;absolutePath?:string};return result.cachePath??result.absolutePath!;},()=>this.closed||this.backups.locked||this.cacheLocation.settings().moving,{remux:async(id,signal)=>{
      await this.cacheLocation.wait();signal.throwIfAborted();this.cacheOperations++;
      try{return await browserVideo.prepare(id,signal);}finally{this.cacheOperations--;}
    },prepare:async(id,session)=>this.handleTrusted({type:'media.compatibilityPath',id,session}) as Promise<{cachePath:string}>,pause:(id,session)=>this.handleTrusted({type:'media.pauseCompatibility',id,session})},{execute:(id,stamp,input)=>this.security.withLanAccount(id,stamp,()=>this.handle(input)),validateDirectory:async directory=>{const resolved=await this.imports.validateDestination(directory),vault=this.vault.location.directory;const inside=(parent:string,child:string)=>{const relative=path.relative(parent,child);return !relative||relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);};if(inside(vault,resolved)||inside(resolved,vault)||inside(resolved,path.dirname(db.name)))throw Error('手机上传目录不能与保险库或数据库目录重叠');return resolved;},notify:this.notify},new ShareRenders(db,()=>this.thumbnailCacheRoot,async id=>(await this.handleTrusted({type:'media.thumbnail',id}) as {cachePath:string}).cachePath,this.notify),path.dirname(profile));
    this.databaseLocation=new DatabaseLocation(db,profile,()=>[this.thumbnailCacheRoot??'',this.vault.location.directory],()=>securityIdle()&&!this.vault.busy&&!this.backups.locked&&!this.backups.inProgress);
    this.organization.extraCacheBusy=name=>this.lan.renderBusy(name)||browserVideo.busy(name);
    this.organization.extraTaskActive=id=>this.lan.renderActive(id);
    this.organization.cacheCleanup.deferWhile(()=>this.vault.busy);
    this.organization.jobs.beforeItem=(id,mediaId)=>this.accountAccess.assertJob(id,mediaId);
    this.organization.jobs.afterTask=id=>{
      const actor=this.db.prepare("SELECT a.account_id AS id,COALESCE(u.username,?) AS username,COALESCE(NULLIF(u.display_name,''),u.username) AS displayName FROM task_actors a LEFT JOIN accounts u ON u.id=a.account_id WHERE a.task_id=?").get('已删除账号',id) as {id:string;username:string;displayName?:string}|undefined;if(!actor)return;
      const task=this.db.prepare('SELECT kind,status,processed,total,error_message AS error FROM tasks WHERE id=?').get(id) as any;
      const files=this.db.prepare('SELECT media_id AS id,file_path AS path,size_bytes AS sizeBytes,fingerprint,status,error,output FROM job_items WHERE task_id=? ORDER BY ordinal').all(id);
      this.security.audit(actor,'job.finished',task.status==='completed'?'success':task.status==='failed'?'failed':'denied',{taskId:id,...task},files);
    };

  }
  start() { this.history.start();this.cacheLocation.recover();this.watcher.start();this.organization.cacheCleanup.start();void this.organization.recycle.recover().then(this.notify);void this.lan.restore();void this.lan.publicAccess.restore(); }
  close() { this.lan.publicAccess.shutdown();this.lan.actions?.close();this.lan.closeRenders();this.lan.close();this.vault.close();this.accountAccess.close();void this.history.close();this.japanese.close();this.closed=true;clearTimeout(this.windowsTimer);this.organization.jobs.suspendWindowsSync();this.windowsAttributes.close();this.cacheLocation.close();this.imports.close();this.watcher.close();this.organization.compatibility.close();this.organization.hoverVideo.close();this.organization.cacheCleanup.close();this.organization.storage.close(); }
  private thumbnailMedia(id: string) {
    const record = rawMedia(this.db, id); if (!record) throw new Error(`Media not found: ${id}`);
    return { ...record, kind: record.kind as 'photo' | 'video', absolutePath: this.organization.filePath(id) };
  }

  private async thumbnailColor(media:ReturnType<LibraryService['thumbnailMedia']>){
    if(media.metadata.hdr!==undefined||media.kind!=='photo'||! /\.(?:avif|heic|heif)$/iu.test(media.absolutePath))return;
    const color=await imageColorInfo(media.absolutePath);if(!this.thumbnailMediaExists(media))throw Error('媒体已变化');
    updateMetadata(this.db,media.id,color);media.metadata={...media.metadata,...color};
  }
  private playbackList?:{key:string;revision:number;ids:string[]};
  private indexReadCache=new Map<string,{revision:number;value:unknown}>();
  private albumRead?:{revision:number;work:Promise<unknown>};
  private indexRead<T>(key:string,read:()=>T):T{if(key.includes('\"liveOnly\":true'))key+=':live:'+livePhotoRevision(this.db);const revision=queryRevision(this.db),cached=this.indexReadCache.get(key);if(cached?.revision===revision)return cached.value as T;const value=read();this.indexReadCache.set(key,{revision:queryRevision(this.db),value});if(this.indexReadCache.size>20)this.indexReadCache.delete(this.indexReadCache.keys().next().value!);return value;}
  private readAlbums():Promise<unknown>{const revision=queryRevision(this.db);if(this.albumRead?.revision===revision)return this.albumRead.work;const cached=this.indexReadCache.get('albums.list');if(cached?.revision===revision)return Promise.resolve(cached.value);
   const work=(async()=>{const visibility=albumCatalogVisibility(this.db),privacy=albumPrivacyMap(this.db),all=listAlbums(this.db),visible=all.filter(album=>!privacy.get(album.id)?.encryptedAlbum),available=new Set(visible.filter(album=>!privacy.get(album.id)?.hiddenByAlbum).map(album=>album.id)),result=[];
    for(let index=0;index<visible.length;index++){const album=visible[index]!,cover=reconcileCover(this.db,album.id,visibility);result.push({...getAlbum(this.db,album.id)!,...privacy.get(album.id),parentId:album.parentId&&available.has(album.parentId)?album.parentId:null,kind:album.isFolder?'folder':albumRule(this.db,album.id)?'smart':'ordinary',rule:albumRule(this.db,album.id),cover,...albumSummary(this.db,album.id,visibility),tagPaths:(this.db.prepare('SELECT path_json AS path FROM album_tag_paths WHERE album_id=?').all(album.id) as {path:string}[]).map(row=>JSON.parse(row.path)),tagIds:(this.db.prepare('SELECT tag_id AS id FROM album_tags WHERE album_id=?').all(album.id) as {id:string}[]).map(tag=>tag.id)});
     // Yield between cards: opening albums must not block thumbnails or input.
     if(index+1<visible.length)await new Promise<void>(resolve=>setImmediate(resolve));
    }
    const existing=albumCatalogHiding(this.db,await existingDirectoryAlbums(this.db,result));if(this.closed)throw new Error('图库已关闭');if(queryRevision(this.db)!==revision)return this.readAlbums();this.indexReadCache.set('albums.list',{revision,value:existing});return existing;
   })();this.albumRead={revision,work};void work.finally(()=>{if(this.albumRead?.work===work)this.albumRead=undefined;}).catch(()=>{});return work;
  }
  private thumbnailKey(mediaId:string,width?:number,height?:number){return `${mediaId}/${rawMedia(this.db,mediaId)?.fingerprint??''}`;}
  private updateThumbnailBatch(taskId:string){
    const counts=this.db.prepare("SELECT COUNT(*) AS total,SUM(status='completed') AS completed,SUM(status='failed') AS failed,SUM(status='pending') AS pending FROM job_items WHERE task_id=?").get(taskId) as {total:number;completed:number;failed:number;pending:number};
    const state=this.db.prepare('SELECT status FROM tasks WHERE id=?').get(taskId) as {status:string};
    this.db.prepare('UPDATE tasks SET status=?,processed=?,total=?,error_code=?,error_message=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(['paused','cancelled'].includes(state.status)?state.status:counts.pending?'running':counts.failed?'failed':'completed',counts.completed+counts.failed,counts.total,counts.failed?'thumbnail_failed':null,counts.failed?`${counts.failed} 项缩略图失败，可仅重试失败项`:null,taskId);
  }
  private enqueueThumbnail(media:ReturnType<LibraryService['thumbnailMedia']>,width?:number,height?:number){
    const previous=this.thumbnailBatch,now=Date.now();let taskId=previous?.id;
    const prior=previous?this.db.prepare('SELECT fingerprint FROM job_items WHERE task_id=? AND media_id=?').get(previous.id,media.id) as {fingerprint:string}|undefined:undefined;
    const state=previous?this.db.prepare('SELECT status FROM tasks WHERE id=?').get(previous.id) as {status:string}|undefined:undefined;
    if(!previous || !state || ['paused','cancelled'].includes(state.status) || now-previous.lastAt>1000 || previous.width!==width || previous.height!==height || prior && prior.fingerprint!==media.fingerprint){taskId=randomUUID();this.db.prepare("INSERT INTO tasks(id,kind,status,total,payload_json) VALUES(?,'thumbnail','running',0,?)").run(taskId,JSON.stringify({batch:true,width,height,info:{snapshotVersion:1}}));}
    this.thumbnailBatch={id:taskId!,lastAt:now,width,height};
    this.db.prepare("INSERT INTO job_items(task_id,media_id,file_path,size_bytes,fingerprint,ordinal) VALUES(?,?,?,?,?,(SELECT total+1 FROM tasks WHERE id=?)) ON CONFLICT(task_id,media_id) DO UPDATE SET status='pending',error=NULL").run(taskId,media.id,media.absolutePath,media.sizeBytes,media.fingerprint,taskId);
    this.updateThumbnailBatch(taskId!);return taskId!;
  }
  private async runThumbnail(mediaId:string,width:number|undefined,height:number|undefined,taskId:string):Promise<any>{
    if(!this.thumbnailCacheRoot)throw new Error('Thumbnail cache is not configured');const cacheRoot=this.thumbnailCacheRoot,key=this.thumbnailKey(mediaId,width,height);const existing=this.thumbnailRequests.get(key);if(existing)return existing;
    this.thumbnailTaskIds.set(key,taskId);
    const work=(async()=>{await Promise.resolve();try{
      const status=this.db.prepare('SELECT status FROM tasks WHERE id=?').get(taskId) as {status:string};if(['paused','cancelled'].includes(status.status))throw new Error('任务已停止，未生成缩略图');
      const media=this.thumbnailMedia(mediaId);const cached=await getCachedThumbnail(media,cacheRoot,{width,height,onPruned:file=>forgetCache(this.db,file),isCurrent:()=>this.thumbnailMediaExists(media)});const result=cached??await generateMediaThumbnail(media,cacheRoot,{width,height,onPruned:file=>forgetCache(this.db,file),isCurrent:()=>this.thumbnailMediaExists(media)});
      if(!this.thumbnailMediaExists(media)){await rm(result.cachePath,{force:true});throw new Error('媒体已移除或更新，未保留过期缩略图');}
      this.db.prepare("UPDATE job_items SET status='completed',error=NULL,output=? WHERE task_id=? AND media_id=?").run(result.cachePath,taskId,mediaId);this.updateThumbnailBatch(taskId);this.thumbnailFailures.delete(key);return {taskId,...(cached?{cached:true}:{}),...result};
    }catch(error){this.db.prepare("UPDATE job_items SET status='failed',error=? WHERE task_id=? AND media_id=? AND EXISTS(SELECT 1 FROM tasks WHERE id=job_items.task_id AND status NOT IN('paused','cancelled'))").run(String(error),taskId,mediaId);this.updateThumbnailBatch(taskId);throw error;}finally{this.thumbnailRequests.delete(key);this.thumbnailTaskIds.delete(key);}})();this.thumbnailRequests.set(key,work);return work;
  }

  private thumbnailMediaExists(media:{id:string;fingerprint:string}){return rawMedia(this.db,media.id)?.fingerprint===media.fingerprint;}

  private historyCandidates(){
    return (this.db.prepare("SELECT id,kind,status,payload_json AS payload FROM tasks WHERE status IN('completed','cancelled','failed','queued','paused','pending')").all() as {id:string;kind:string;status:string;payload:string}[]).filter(task=>!this.historyTaskActive(task.id)&&!(task.kind==='vault-move'&&this.vault.location.pending?.id===task.id)&&!(task.kind==='vault'&&this.db.prepare("SELECT 1 FROM vault_jobs WHERE id=? AND state<>'completed'").get(task.id)));
  }
  private historyTaskActive(id:string){
    if(this.lan?.renderActive(id))return true;
    if(this.vault?.location.pending?.id===id)return true;
    if(this.vault?.location.pending?.id===id)return true;
    if(this.cacheLocation.isActive(id)||this.imports.isActive(id)||[...this.thumbnailTaskIds.values()].includes(id)||this.directories.isActive(id)||this.organization.isTaskActive(id))return true;
    const task=this.db.prepare("SELECT payload_json AS payload FROM tasks WHERE id=? AND kind='scan'").get(id) as {payload:string}|undefined;
    if(task){try{const root=JSON.parse(task.payload).root;return Boolean(root&&scanIsActive(this.db,root));}catch{}}
    return false;
  }

  handle(input:unknown):Promise<unknown>{
    const username=this.diagnosticSink?this.security.status().user?.username:undefined;
    return traceUser4(username,(input as any)?.type,this.diagnosticSink,()=>this.handleCommand(input));
  }
  private async handleCommand(input:unknown):Promise<unknown>{
    if(typeof (input as any)?.type==='string'&&(input as any).type.startsWith('lan.')){this.security.requireAdmin();if(this.backups.locked)throw new Error('恢复已准备完成，请重启应用或取消恢复');return this.lan.control(String((input as any).type).startsWith('lan.public')?publicAccessCommandSchema.parse(input):lanCommandSchema.parse(input));}
    const m3=m3SecurityCommandSchema.safeParse(input);
    if(m3.success){if(this.backups.locked)throw new Error('恢复已准备完成，请重启应用或取消恢复');const command=m3.data;
      if(command.type==='recovery.restoreVault'){await this.recovery.verify(command.recoveryCode);return this.vault.recoverAccount(command.username,command.password,command.vaultRecoveryCode);}
      if(command.type.startsWith('recovery.'))return this.recovery.handle(command as any);
      if(command.type==='albums.privacyPreview'||command.type==='albums.setHidden'){const actor=this.security.requirePermission('manageHiddenMedia');if(actor.role!=='admin')this.accountAccess.reader(actor).assertAlbum(command.id);const current=await managedAlbumPrivacyScope(this.db,command.id);this.security.assertCurrent(actor);if(actor.role!=='admin'){const reader=this.accountAccess.reader(actor);for(const album of current.albums)reader.assertAlbum(String(album.id));reader.assertMedia(current.mediaIds);}if(command.type==='albums.privacyPreview'){const {mediaIds,...scope}=current;return {...scope,albums:scope.albums.map(row=>({id:row.id,name:row.name,parentId:row.parent_id}))};}const value=setAlbumHidden(this.db,command.id,command.hidden,command.revision,current.albums.map(row=>row.id));this.security.audit(actor,command.type,'success',{id:command.id,hidden:command.hidden,...value});this.notify();this.accountAccess.close();this.vault.lock();return value;}
      if(command.type==='audit.export')return exportAudit(this.db,this.security,this.recovery,command);
      return this.vault.handle(command as any);
    }
    const value=input as any;
    if(value?.type==='jobs.control'&&this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='share-preview'").get(value.id)){organizationCommandSchema.parse(input);return this.lan.controlRender(value.id,value.action);}
    if(value?.type==='jobs.control'&&this.db.prepare("SELECT 1 FROM lan_uploads WHERE id=?").get(value.id)){organizationCommandSchema.parse(input);return this.lan.actions?.control(value.id,value.action);}
    if(value?.type==='jobs.control'&&this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='vault-move'").get(value.id)){organizationCommandSchema.parse(input);const actor=this.security.requireAdmin();if(['resume','retry'].includes(value.action))this.vault.lock();return this.vault.location.control(value.id,value.action,()=>this.security.assertCurrent(actor));}
    if(value?.type==='jobs.control'&&(this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='vault'").get(value.id))){organizationCommandSchema.parse(input);return this.vault.handle(value.action==='pause'||value.action==='cancel'?{type:'vault.control',id:value.id,action:value.action}:{type:'vault.resume',id:value.id});}

    if(typeof (input as any)?.type==='string'&&(input as any).type.startsWith('security.')){
      const command=securityCommandSchema.parse(input);
      try{if(command.type==='security.changePassword'){const actor=this.security.principal();return await this.vault.changeAccountPassword(actor.id,command.oldPassword,command.password,()=>this.security.handle(command));}return await this.security.handle(command);}catch(error){if(!['security.status','security.login'].includes(command.type)){let actor=null;try{actor=this.security.principal();}catch{}this.security.audit(actor,command.type,'failed',{id:(command as any).id,username:(command as any).username});}throw error;}
    }
    const secure=securityCommandSchema.safeParse(input),protection=dataProtectionCommandSchema.safeParse(input),organized=organizationCommandSchema.safeParse(input);
    const command=secure.success?secure.data:protection.success?protection.data:organized.success?organized.data:libraryCommandSchema.parse(input);
    let actor;try{actor=this.security.principal();}catch(error){throw error;}
    let authorized;try{authorized=diagnosticStep('authorize',()=>this.accountAccess.authorize(actor,command));}catch(error){this.security.audit(actor,command.type,'denied',{id:(command as any).id,action:(command as any).action});throw error;}
    const targetIds=(authorized as any).mediaIds??(authorized.type.startsWith('media.')&&(authorized as any).id?[(authorized as any).id]:[]);
    if(targetIds.length&&!/\.(?:list|search|stats|filteredStats|details|tags|cardTags|thumbnail|previewPath|filePath|animation|compatibilityPath|hoverPreview|cancelHover|pauseCompatibility|delivery)$/u.test(authorized.type)&&this.db.prepare("SELECT 1 FROM vault_items WHERE state='importing' AND source_media_id IN(SELECT value FROM json_each(?))").get(JSON.stringify(targetIds)))throw new Error('所选媒体正在移入保险库，请暂停或取消该任务后再编辑');
    return this.security.run(actor,authorized,async()=>{
      if(authorized.type==='access.external')return {ok:true};
      if(actor.role==='member'&&authorized.searchLanguage==='ja'&&(authorized as any).query){const names=this.accountAccess.reader(actor).db.prepare('SELECT DISTINCT file_name AS name FROM media').all() as {name:string}[];await this.japanese.read(names.map(row=>row.name));}
      const scoped=diagnosticStep('scoped-read',()=>this.accountAccess.read(actor,authorized));
      if(scoped.handled){const value=await scoped.value;this.security.assertCurrent(actor);
       if(authorized.type==='albums.list'){
        const rows=await diagnosticAsync('album-directory-filter',()=>existingDirectoryAlbums(this.db,value as any[]));this.security.assertCurrent(actor);
        return diagnosticStep('album-visibility-filter',()=>{const visible=albumCatalogHiding(this.db,rows).filter(row=>!row.hiddenByVisibility),ids=new Set(visible.map(row=>row.id));return visible.map(row=>({...row,parentId:row.parentId&&ids.has(row.parentId)?row.parentId:null}));});
       }return value;
      }
      return diagnosticAsync('trusted-read',()=>this.handleTrusted(authorized));
    });
  }
  private async handleTrusted(input:unknown):Promise<unknown>{
    const kind=(input as any)?.type;
    if(this.backups.locked&&!['backup.status','backup.cancelRestore','health'].includes(kind))throw new Error('恢复已准备完成，请重启应用或取消恢复');
    if(typeof kind==='string'&&(kind.startsWith('backup.')||kind.startsWith('history.')||kind.startsWith('database.'))){
      const command=dataProtectionCommandSchema.parse(input);
      switch(command.type){
        case 'database.status':return this.databaseLocation.status();
        case 'database.preview':return this.databaseLocation.preview(command.directory);
        case 'database.schedule':
        case 'database.cancel':{
          const actor=this.security.requireAdmin();
          return this.databaseLocation.update(command.type==='database.schedule'?command:null,()=>this.security.assertCurrent(actor));
        }
        case 'backup.status':return this.backups.status();
        case 'backup.create':return this.backups.create(command.directory,command.preferences);
        case 'backup.preview':return this.backups.preview(command.directory);
        case 'backup.restore':{if((await this.databaseLocation.status()).pending)throw Error('请先取消数据库迁移计划。');if(this.vault.status().busy)throw new Error('请先暂停保险库任务，再恢复备份');this.vault.lock();this.watcher.close();this.history.pause();try{const result=await this.backups.stage(command.token);clearTimeout(this.windowsTimer);return result;}catch(error){this.watcher.start();this.history.start();throw error;}}
        case 'backup.cancelRestore':{const result=await this.backups.cancel();this.watcher.start();this.history.start();this.scheduleWindowsSync();return result;}
        case 'backup.consumePreferences':return this.backups.consumePreferences();
        case 'backup.ackPreferences':return this.backups.acknowledgePreferences();
        case 'history.settings':return this.history.settings();
        case 'history.configure':return this.history.configure(command.policy);
        case 'history.run':return this.history.run();
        case 'history.export':return this.history.export(command.directory);
        case 'history.open':return this.history.openArchive(command.directory);
        case 'history.close':return this.history.closeArchive(command.token);
        case 'history.page':return this.history.page(command.token,command.query,command.kind,command.status,command.limit,command.offset);
        case 'history.items':return this.history.items(command.token,command.taskId,command.limit,command.offset);
      }
    }
    if(kind==='media.livePhoto'||kind==='media.livePhotoBundle'){const command=organizationCommandSchema.parse(input);if(command.type==='media.livePhoto'){return this.livePhotos.read(command.id);}if(command.type==='media.livePhotoBundle'){const clip=await this.livePhotos.read(command.id);return clip?.videoId?[command.id,clip.videoId]:[command.id];}}
    if(kind==='text.japaneseReadings'){const command=organizationCommandSchema.parse(input);if(command.type==='text.japaneseReadings')return this.japanese.read(command.texts);}
    const search=(kind==='media.playlist'?(input as any).source:input) as any;
    if(search?.searchLanguage==='ja' && (search.query?.trim() || search.fileNames?.length || search.excludeFileNames?.length)){
      // Read names from the index, never from media files. The worker coalesces
      // requests and reuses previously computed readings across all search scopes.
      const texts=(this.db.prepare("SELECT name AS text FROM tags UNION SELECT english_name AS text FROM tags WHERE english_name<>'' UNION SELECT value AS text FROM tag_options,json_each(aliases_json)").all() as {text:string}[]).map(row=>row.text);
      if(search.query || search.fileNames?.length || search.excludeFileNames?.length)texts.push(...(this.db.prepare("SELECT DISTINCT COALESCE(NULLIF(file_name,''),absolute_path) AS text FROM media").all() as {text:string}[]).map(row=>row.text));
      await this.japanese.read(texts);
    }
    const cacheAccess=['media.thumbnail','media.previewPath','media.compatibilityPath','media.hoverPreview','tasks.retryThumbnail','tasks.retryThumbnails','storage.report','storage.cachePreview','storage.clearCache'].includes(kind) || kind==='jobs.control' && ['resume','retry'].includes((input as any)?.action) && Boolean(this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind IN('cache-cleanup','thumbnail','video-preview')").get((input as any).id));
    if(!cacheAccess)return this.dispatch(input);
    await this.cacheLocation.wait();this.cacheOperations++;try{const result=await this.dispatch(input);if(result&&typeof result==='object'&&'cachePath' in result&&typeof result.cachePath==='string'&&this.thumbnailCacheRoot)await rememberCache(this.db,this.thumbnailCacheRoot,result.cachePath);return result;}finally{this.cacheOperations--;}
  }
  private async dispatch(input:unknown):Promise<unknown>{
    if((input as any)?.type==='tasks.retryThumbnail'||(input as any)?.type==='jobs.control'&&['resume','retry'].includes((input as any)?.action)){
      const task=this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND error_message='重复文件索引已合并，请重新发起此操作' AND json_extract(payload_json,'$.info.superseded')=1").get((input as any).id);
      if(task)throw new Error('重复文件索引已合并，请重新发起此操作');
    }
    if(String((input as any)?.type??'').startsWith('cache.')){
      const command=organizationCommandSchema.parse(input);
      if(command.type==='cache.settings')return this.cacheLocation.settings(true);
      if(command.type==='cache.setupPreview')return this.cacheLocation.initialPreview(command.directory,command.libraryPath);
      if(command.type==='cache.setup')return this.cacheLocation.configureInitial(command.directory,command.libraryPath);
      if(command.type==='cache.movePreview')return this.cacheLocation.preview(command.directory,command.requestId);
      if(command.type==='cache.movePreviewStatus')return this.cacheLocation.previewStatus(command.requestId);
      if(command.type==='cache.cancelMovePreview')return this.cacheLocation.cancelPreview(command.requestId);
      if(command.type==='cache.move'){
        if(this.vault.location.pending||this.vault.location.busy)throw new Error('请先完成或取消保险库目录迁移。');
        return this.cacheLocation.start(command.token);
      }
    }
    if((input as any)?.type==='jobs.control' || (input as any)?.type==='jobs.result'){
      const parsed=organizationCommandSchema.parse(input);
      const cacheTask=(parsed.type==='jobs.control'||parsed.type==='jobs.result')?this.db.prepare("SELECT payload_json AS payloadJson FROM tasks WHERE id=? AND kind='cache-move'").get(parsed.id) as {payloadJson:string}|undefined:undefined;
      if(cacheTask&&(parsed.type==='jobs.control'||parsed.type==='jobs.result')){
        if(parsed.type==='jobs.control')return this.cacheLocation.control(parsed.id,parsed.action);
        return {...this.organization.jobs.result(parsed.id,parsed.limit,parsed.offset),payloadJson:cacheTask.payloadJson,committed:['cleanup','done'].includes(JSON.parse(cacheTask.payloadJson).phase),active:this.cacheLocation.isActive(parsed.id),...this.cacheLocation.progress(parsed.id)};
      }
    }

    if(String((input as any)?.type??'').startsWith('imports.')){
      const command=organizationCommandSchema.parse(input);
      if(command.type==='imports.discard')return this.imports.discard(command.token);
      if(command.type==='imports.settings')return this.imports.settings();
      if(command.type==='imports.configure')return this.imports.configure(command.directory,command.skipPrompt);
      if(command.type==='imports.preview')return this.imports.preview(command.sources);
      if(command.type==='imports.resolveRemoved')return this.imports.resolveRemoved(command.token,command.restore);
      if(command.type==='imports.conflicts')return this.imports.conflicts(command.token,command.directory);
      if(command.type==='imports.start')return this.imports.start(command.token,command.directory,command.remember,command.conflictPolicy,command.conflictToken);
    }
    if((input as any)?.type==='jobs.control'){
      const parsed=organizationCommandSchema.parse(input);
      if(parsed.type==='jobs.control' && this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='import'").get(parsed.id))return this.imports.control(parsed.id,parsed.action);
    }
    if((input as any)?.type==='jobs.result'){
      const parsed=organizationCommandSchema.parse(input);
      if(parsed.type==='jobs.result'&&this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind IN('vault','vault-move')").get(parsed.id))return {...this.organization.jobs.result(parsed.id,parsed.limit,parsed.offset),active:this.vault.isActive(parsed.id)};
      if(parsed.type==='jobs.result' && this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='import'").get(parsed.id))return {...this.organization.jobs.result(parsed.id,parsed.limit,parsed.offset),active:this.imports.isActive(parsed.id),...this.imports.progress(parsed.id)};
    }

    if(['tasks.historyPreview','tasks.clearHistory'].includes((input as any)?.type)){
      const command=organizationCommandSchema.parse(input),candidates=this.historyCandidates();
      if(command.type==='tasks.historyPreview')return {completed:candidates.filter(task=>task.status==='completed').length,cancelled:candidates.filter(task=>task.status==='cancelled').length,failed:candidates.filter(task=>task.status==='failed').length,pending:candidates.filter(task=>['queued','paused','pending'].includes(task.status)).length,items:candidates.map(({id,status})=>({id,status}))};
      if(command.type==='tasks.clearHistory'){
        const selected=command.taskIds?new Set(command.taskIds):null;
        const isPending=(task:{status:string})=>['queued','paused','pending'].includes(task.status);
        const ids=candidates.filter(task=>(command.includeFailed || task.status!=='failed')&&(command.includePending||!isPending(task))&&(!selected||selected.has(task.id))).map(task=>task.id);
        const removed=this.db.transaction(()=>this.db.prepare('DELETE FROM tasks WHERE id IN(SELECT value FROM json_each(?)) AND status IN(\'completed\',\'cancelled\',\'failed\',\'queued\',\'paused\',\'pending\')').run(JSON.stringify(ids)).changes)();
        if(this.thumbnailBatch && ids.includes(this.thumbnailBatch.id))this.thumbnailBatch=undefined;
        this.notify();return {removed};
      }
    }
    if((input as any)?.type==='jobs.control'){
      const command=organizationCommandSchema.parse(input);
      if(command.type==='jobs.control' && this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='thumbnail'").get(command.id)){
        if(command.action==='pause'||command.action==='cancel'){this.db.prepare('UPDATE tasks SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(command.action==='pause'?'paused':'cancelled',command.id);this.notify();return {ok:true};}
        return this.handle({type:'tasks.retryThumbnail',id:command.id});
      }
    }
    if((input as any)?.type==='jobs.control'){const parsed=organizationCommandSchema.parse(input);if(parsed.type==='jobs.control' && this.db.prepare("SELECT 1 FROM tasks WHERE id=? AND kind='directory-rules'").get(parsed.id))return this.directories.control(parsed.id,parsed.action);}
    if((input as any)?.type==='jobs.result'){const parsed=organizationCommandSchema.parse(input);if(parsed.type==='jobs.result'){const row=this.db.prepare("SELECT payload_json AS payload FROM tasks WHERE id=? AND kind='directory-rules'").get(parsed.id) as {payload:string}|undefined;if(row){const result=this.organization.jobs.result(parsed.id,parsed.limit,parsed.offset);const payload=JSON.parse(row.payload);const scan=payload.phase==='scan'?this.db.prepare('SELECT processed,total FROM tasks WHERE id=?').get(parsed.id+'-scan') as {processed:number;total:number}|undefined:undefined;return {...result,...(scan && result.status==='running'?scan:{}),active:this.directories.isActive(parsed.id),phase:payload.phase==='scan'?'扫描并应用目录规则':'整理已索引媒体'};}}}
    const organization = organizationCommandSchema.safeParse(input);
    if (organization.success) {
      const result=await this.organization.handle(organization.data,this.security.isLanRequest()),type=organization.data.type;
      if(type==='organization.configure')this.watcher.sync();
      // Reads must not wait for unrelated Windows file-attribute work. Mutations
      // already notify the background scheduler; these explicit privacy actions
      // additionally return their task ID for immediate progress feedback.
      if(!['tags.setHidden','tags.setPrivacy','tags.options','organization.configure'].includes(type))return result;
      const taskId=await this.flushWindowsSync();return taskId&&result&&!Array.isArray(result)?{...result,visibilityTaskId:taskId}:result;
    }
    const command: LibraryCommand = libraryCommandSchema.parse(input);
    switch (command.type) {
      case 'health': return getHealth(this.db);
      case 'media.formats':return libraryFormats(this.db,command.hiddenOnly);
      case 'roots.list': return listLibraryRoots(this.db);
      case 'roots.mediaIds':return rootMediaIds(this.db,command.id);
      case 'roots.preview':return this.directories.preview(command.absolutePath,command.id,command.refresh);
      case 'roots.configuration':return directoryConfiguration(this.db,command.id);
      case 'roots.configure':return this.directories.configure(command);
      case 'media.cardTags':return mediaCardTags(this.db,command.mediaIds);
      case 'roots.addAndScan': {
        if(listLibraryRoots(this.db).some(root=>path.resolve(root.absolutePath).toLowerCase()===path.resolve(command.absolutePath).toLowerCase()))throw new Error('该目录已添加，请在目录设置中编辑');
        const root = addLibraryRoot(this.db, command.absolutePath, command.label);
        const result = await scanDirectory(this.db, root.absolutePath, { rootId: root.id, notify: this.notify }); this.watcher.sync(); return { root, ...result };
      }
      case 'roots.scan': {
        const root = listLibraryRoots(this.db).find((item) => item.id === command.id);
        if (!root) throw new Error(`Library root not found: ${command.id}`);
        if (!root.enabled) throw new Error('图库目录已停用，请先启用目录再扫描');
        return { root, ...(await scanDirectory(this.db, root.absolutePath, { rootId: root.id, notify: this.notify })) };
      }
      case 'roots.hiddenList':return listLibraryRoots(this.db);
      case 'roots.setHidden':{setDirectoryHidden(this.db,command.id,command.hidden);this.notify();return {ok:true};}
      case 'roots.setEnabled': {
        if (!listLibraryRoots(this.db).some((root) => root.id === command.id)) throw new Error(`Library root not found: ${command.id}`);
        setLibraryRootEnabled(this.db, command.id, command.enabled);
        const root=listLibraryRoots(this.db).find((item)=>item.id===command.id)!;
        if(!command.enabled)this.db.prepare("UPDATE tasks SET status='paused',payload_json=json_set(payload_json,'$.pausedByRoot',1) WHERE kind='scan' AND status='running' AND json_extract(payload_json,'$.root')=?").run(root.absolutePath);
        else for(const task of this.db.prepare("SELECT id FROM tasks WHERE kind='scan' AND status='paused' AND json_extract(payload_json,'$.root')=? AND json_extract(payload_json,'$.pausedByRoot')=1").all(root.absolutePath) as {id:string}[]) void scanDirectory(this.db,root.absolutePath,{rootId:root.id,taskId:task.id,notify:this.notify}).catch(()=>{});
        this.watcher.sync(); this.notify();
        return { ok: true, enabled: command.enabled };
      }
      case 'roots.remove': {
        const root=listLibraryRoots(this.db).find((item)=>item.id===command.id);
        if(root)this.db.prepare("UPDATE tasks SET status='cancelled' WHERE kind IN('scan','directory-rules') AND status IN('running','paused','queued') AND json_extract(payload_json,'$.root')=?").run(root.absolutePath);
        const removedMedia = removeLibraryRoot(this.db, command.id);
        this.watcher.sync(); this.notify();
        return { ok: true, removedMedia };
      }
      case 'media.list': return listMedia(this.db, command);
      case 'media.timeline': return this.indexRead(JSON.stringify(command),()=>mediaTimeline(this.db,command.query,command));
      case 'media.search': return searchMedia(this.db, command.query, command);
      case 'media.hiddenReasons': {if(this.db.prepare('SELECT 1 FROM album_private_media WHERE id IN(SELECT value FROM json_each(?))').get(JSON.stringify(command.mediaIds)))throw new Error('该媒体因相册隐藏，请在相册的隐藏管理中取消隐藏');if(this.db.prepare(`SELECT 1 FROM media m WHERE m.id IN(SELECT value FROM json_each(?)) AND ${directoryHiddenSql()}`).get(JSON.stringify(command.mediaIds)))throw new Error('该媒体因目录隐藏，请在管理隐藏目录中取消隐藏');return hiddenReasons(this.db,command.mediaIds);}
      case 'media.hide': {
        if(!rawMedia(this.db,command.id))throw new Error('媒体不存在');
        if(this.db.prepare('SELECT 1 FROM trash_entries WHERE media_id=?').get(command.id))throw new Error('请先还原回收站中的媒体');
        hideMedia(this.db,command.id);this.notify();return {ok:true,taskId:await this.flushWindowsSync()};
      }
      case 'media.unhide': {
        if(!rawMedia(this.db,command.id))throw new Error('媒体不存在');
        unhideMedia(this.db,command.id,command.tagIds);this.notify();return {ok:true,taskId:await this.flushWindowsSync(),remaining:hiddenReasons(this.db,[command.id])};
      }
      case 'media.removeFromIndex': {const removed=removeMediaFromIndex(this.db, command.id);if(removed)this.notify();return { ok: true,removed:Boolean(removed),absolutePath:removed?.absolutePath };}
      case 'media.stats': return getMediaStats(this.db);
      case 'media.filteredStats': return this.indexRead(JSON.stringify(command),()=>searchMediaStats(this.db,command.query,command));
      case 'media.playlist': {
        const source=command.source,key=JSON.stringify(source)+':live:'+livePhotoRevision(this.db),revision=queryRevision(this.db);if(this.playbackList?.key===key&&this.playbackList.revision===revision)return this.playbackList.ids;
        const ids=source.scope==='album' ? searchPlaybackIds(this.db,source.query,{...source,albumId:source.id,sortBy:source.sortBy??'capturedAt'}) : source.scope==='tag' ? searchPlaybackIds(this.db,source.query,{...source,tagId:source.id}) : searchPlaybackIds(this.db,source.query,source);
        this.playbackList=ids.length<=100000?{key,revision,ids}:undefined;return ids;
      }
      case 'media.playbackItems': return this.indexRead(JSON.stringify(command),()=>getMediaByIds(this.db,command.mediaIds,Boolean(command.includeHidden)));
      case 'albums.list': return this.readAlbums();
      case 'albums.create': return createAlbum(this.db, command.name, command.description);
      case 'albums.update': updateAlbum(this.db, command.id, command); return getAlbum(this.db, command.id);
      case 'albums.move': setAlbumParent(this.db,command.id,command.parentId);this.notify();return {ok:true};
      case 'albums.deletePreview': return albumDeletionPreview(this.db,command.id,command.deleteMedia);
      case 'albums.delete': {
        if(getAlbum(this.db,command.id)&&albumSubtree(this.db,command.id).some(row=>this.db.prepare('SELECT 1 FROM album_privacy WHERE album_id=? AND vault_group_id IS NOT NULL').get(row.id)))throw new Error('请先在保险库中移出加密相册，再删除此层级');
        if(command.deleteMedia&&!command.revision)throw new Error('请先确认相册及媒体删除范围');
        const result=this.db.transaction(()=>{
          const plan=albumDeletionPreview(this.db,command.id,command.deleteMedia);
          if(!plan.total)return {ok:true,deletedIds:[],mediaIds:[],jobId:undefined};
          if(command.revision&&command.revision!==plan.revision)throw new Error(command.deleteMedia?'相册内容已变化，请重新确认':'相册层级已变化，请重新确认');
          const mediaIds=plan.mediaIds;
          if(mediaIds.length&&!this.organization.jobs.canStart())throw new Error('后台任务队列已满，最多排队 3 个任务');
          const jobId=mediaIds.length?this.organization.jobs.start({type:'jobs.start',kind:'delete',deleteMode:'software',mediaIds,hidden:true,tagAction:'add',naming:'original',prefix:'Lumina',folders:false,byAlbum:false,stripGps:false,xmp:false}).id:undefined;
          const deletedIds=deleteAlbum(this.db,command.id);
          return {ok:true,deletedIds,mediaIds,jobId};
        })();this.notify();return result;
      }
      case 'albums.filteredStats': return searchMediaStats(this.db,command.query,{...command,albumId:command.id});
      case 'tags.filteredStats': return searchMediaStats(this.db,command.query,{...command,tagId:command.id});
      case 'albums.media': return listAlbumMedia(this.db, command.id, command);
      case 'albums.addMedia': return { added: addMediaToAlbum(this.db, command.id, command.mediaIds) };
      case 'albums.removeMedia': {const result=removeAlbumItems(this.db,command.id,command.mediaIds);this.notify();return result;}
      case 'albums.setCover': setAlbumCover(this.db, command.id, command.mediaId); return getAlbum(this.db, command.id);
      case 'media.setTags': changeMediaAvailability(this.db,command.id,()=>setMediaTags(this.db, command.id, command.tagNames,command.paths));this.notify(); return { ok: true };
      case 'media.tags': return listMediaTags(this.db, command.id);
      case 'media.addTag': changeMediaAvailability(this.db,command.id,()=>addTagToMedia(this.db, command.id, command.tagName,command.pathIds,command.replaceLegacy));this.notify(); return { ok: true };
      case 'media.removeTag': changeMediaAvailability(this.db,command.id,()=>removeTagFromMedia(this.db, command.id, command.tagName,command.pathIds,command.branch));this.notify(); return { ok: true };
      case 'media.thumbnail': {
        if (!this.thumbnailCacheRoot) throw new Error('缩略图缓存目录未设置');
        const media=this.thumbnailMedia(command.id),key=this.thumbnailKey(command.id);
        if(command.cachedOnly){
          const cached=await getCachedThumbnail(media,this.thumbnailCacheRoot,{isCurrent:()=>this.thumbnailMediaExists(media)});
          return cached&&this.thumbnailMediaExists(media)?{cached:true,...cached}:null;
        }
        const existing=this.thumbnailLookups.get(key);if(existing)return existing;
        const failure=this.thumbnailFailures.get(key);if(!command.retry&&failure&&Date.now()-failure.at<30000)throw failure.error;
        this.thumbnailFailures.delete(key);
        // Lock before the first asynchronous disk check, across every UI size.
        const work=(async()=>{
          await this.thumbnailColor(media);
          const cached=await diagnosticAsync('thumbnail-cache',()=>getCachedThumbnail(media,this.thumbnailCacheRoot!,{onPruned:file=>forgetCache(this.db,file),isCurrent:()=>this.thumbnailMediaExists(media)}));
          if(!this.thumbnailMediaExists(media))throw new Error('媒体已移除或更新，请刷新后重试');
          if(cached)return {taskId:null,cached:true,...cached};
          const running=this.thumbnailRequests.get(key);if(running)return running;
          const taskId=this.enqueueThumbnail(media);return diagnosticAsync('thumbnail-generate',()=>this.runThumbnail(command.id,undefined,undefined,taskId));
        })();this.thumbnailLookups.set(key,work);
        try{return await work;}catch(error){this.thumbnailFailures.set(key,{at:Date.now(),error});if(this.thumbnailFailures.size>512)this.thumbnailFailures.delete(this.thumbnailFailures.keys().next().value!);throw error;}finally{if(this.thumbnailLookups.get(key)===work)this.thumbnailLookups.delete(key);}
      }
      case 'media.filePath': {
        const media = this.thumbnailMedia(command.id);
        if (!media) throw new Error(`Media not found: ${command.id}`);
        return { absolutePath: media.absolutePath, kind: media.kind,contentType:media.kind==='photo'?({gif:'image/gif',png:'image/png',webp:'image/webp',jpeg:'image/jpeg',avif:'image/avif'} as Record<string,string>)[media.metadata?.format??'']:undefined };
      }
      case 'tags.list': if(command.includeHidden)this.security.requirePermission('manageHiddenTags');return this.indexRead('tags.list:'+Boolean(command.includeHidden),()=>tagCatalog(this.db,command.includeHidden));
      case 'tags.create': return this.db.transaction(()=>{
        const existing=findTag(this.db,command.name);const parents=command.parentIds??(command.parentId?[command.parentId]:[]);
        if(existing && !parents.length)throw new Error('标签名称已存在');
        const id=createTag(this.db,command.name);for(const parent of parents)addTagReference(this.db,id,parent);
        if(!existing && command.englishName!==undefined)this.db.prepare('UPDATE tags SET english_name=? WHERE id=?').run(command.englishName,id);
        reconcileAllCovers(this.db);refreshMediaStats(this.db);this.notify();return {id,name:command.name,reused:Boolean(existing)};
      })();
      case 'tags.rename': renameTag(this.db, command.id, command.name); return { ok: true };
      case 'tags.delete': {
        if(command.mode==='reference'){if(command.parentId===undefined)throw new Error('请选择要删除的父标签引用');removeTagReference(this.db,command.id,command.parentId);reconcileAllCovers(this.db);}else deleteTag(this.db,command.id,command.deleteChildren);
        refreshMediaStats(this.db);this.notify();return {ok:true};
      }
      case 'tags.media': return listTagMedia(this.db, command.id, command);
      case 'tasks.list': return listTasks(this.db, command.limit);
      case 'tasks.retryThumbnail': {
        const task = this.db.prepare("SELECT kind, payload_json as payloadJson FROM tasks WHERE id=?").get(command.id) as { kind: string; payloadJson: string | null } | undefined;
        if (!task || task.kind !== 'thumbnail' || !task.payloadJson) throw new Error(`Thumbnail task not found: ${command.id}`);
        const payload=JSON.parse(task.payloadJson) as {batch?:boolean;mediaId?:string;width?:number;height?:number};
        let targets=this.db.prepare("SELECT media_id AS id FROM job_items WHERE task_id=? AND status<>'completed' ORDER BY ordinal").all(command.id) as {id:string}[];
        if(!targets.length){const completed=this.db.prepare('SELECT media_id AS id FROM job_items WHERE task_id=? ORDER BY ordinal').all(command.id) as {id:string}[];if(completed.length){this.db.prepare("UPDATE tasks SET status='completed',error_code=NULL,error_message=NULL WHERE id=?").run(command.id);let cached=null;if(completed.length===1 && this.thumbnailCacheRoot){try{cached=await getCachedThumbnail(this.thumbnailMedia(completed[0]!.id),this.thumbnailCacheRoot,{width:payload.width,height:payload.height});}catch{/* A completed historical task may outlive its media. */}}return {taskId:command.id,mediaIds:[],cached:true,...cached};}}
        if(!targets.length && payload.mediaId){const media=this.thumbnailMedia(payload.mediaId);this.db.prepare('INSERT OR IGNORE INTO job_items(task_id,media_id,file_path,size_bytes,fingerprint,ordinal) VALUES(?,?,?,?,?,1)').run(command.id,media.id,media.absolutePath,media.sizeBytes,media.fingerprint);targets=[{id:media.id}];}
        if(!targets.length)throw new Error('旧任务缺少媒体明细，无法恢复');
        this.db.prepare("UPDATE tasks SET status='running' WHERE id=?").run(command.id);
        const reset=this.db.prepare("UPDATE job_items SET status='pending',error=NULL WHERE task_id=? AND media_id=?");for(const target of targets)reset.run(command.id,target.id);this.updateThumbnailBatch(command.id);
        const promises=targets.map((target)=>this.runThumbnail(target.id,payload.width,payload.height,command.id));if(promises.length===1)return {...await promises[0],mediaIds:targets.map(target=>target.id)};void Promise.allSettled(promises);return {taskId:command.id,queued:true,mediaIds:targets.map(target=>target.id)};
      }
      default: return command satisfies never;
    }
  }
}

export { createTag, deleteTag };

