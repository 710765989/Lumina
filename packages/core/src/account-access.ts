import {ordinaryAlbumTagPaths,findTag,ordinaryAlbumTagIds,tagFamilySql,type LuminaDatabase} from '@lumina/storage';
import type {Capability} from '@lumina/contracts';
import {AccountReader} from './account-reader.js';
import {LocalSecurity,type Principal} from './local-security.js';
const readCommands=new Set(['health','roots.list','media.list','media.search','media.stats','media.filteredStats','media.timeline','media.formats','media.cardTags','media.playlist','media.playbackItems','albums.list','albums.media','albums.filteredStats','albums.cover','albums.defaultCover','tags.list','tags.media','tags.filteredStats','tags.recent','tags.searchPreferences','media.tagSummary','media.nameSuggestions','media.details','media.albums','albums.reveal','media.tags','geo.media','geo.stats','geo.timeline','geo.ids','geo.places','geo.coverCandidates','media.thumbnail','media.previewPath','media.compatibilityPath','media.pauseCompatibility','media.hoverPreview','media.cancelHover','media.livePhoto','media.livePhotoBundle','media.animation','media.filePath','text.japaneseReadings']);
export class AccountAccess{
 private readers=new Map<string,AccountReader>();
 constructor(private db:LuminaDatabase,private security:LocalSecurity){}
 reader(actor:Principal){let reader=this.readers.get(actor.id);if(!reader){reader=new AccountReader(this.db,actor.id);this.readers.set(actor.id,reader);}reader.refresh();return reader;}
 close(){for(const reader of this.readers.values())reader.close();this.readers.clear();}
 private assertTagNames(names:string[],pathIds?:string[]){
  if(pathIds){if(this.db.prepare(`SELECT 1 FROM tag_options WHERE blocked=1 AND tag_id IN(SELECT value FROM json_each(?))`).get(JSON.stringify(pathIds)))throw new Error('隐藏标签仅管理员可添加');return;}
  for(const name of names){const tag=findTag(this.db,name);if(tag)this.assertTags([tag.id]);}
 }
 private assertTags(ids:string[]){
  if(ids.length&&this.db.prepare(`SELECT 1 FROM (${tagFamilySql}) f JOIN tag_options o ON o.tag_id=f.ancestor WHERE f.id IN(SELECT value FROM json_each(?)) AND o.blocked=1 LIMIT 1`).get(JSON.stringify(ids)))throw new Error('隐藏标签及其子标签仅管理员可添加');
 }
 private taskWhere(){return `FROM main.tasks t JOIN main.task_actors a ON a.task_id=t.id WHERE a.account_id=?
  AND t.kind IN('tags','delete','export','thumbnail','video-preview','visibility') AND (t.kind<>'visibility' OR COALESCE((SELECT json_extract(permissions_json,'$.manageHiddenMedia') FROM main.accounts WHERE id=a.account_id),0)=1) AND json_extract(t.payload_json,'$.options.rootId') IS NULL
  AND NOT EXISTS(SELECT 1 FROM main.job_items i JOIN main.media m ON m.id=i.media_id WHERE i.task_id=t.id AND
   (m.id IN(SELECT id FROM denied_media) OR (m.id NOT IN(SELECT id FROM media) AND NOT(t.kind='delete' AND i.status='completed' AND EXISTS(SELECT 1 FROM main.trash_entries x WHERE x.media_id=m.id)))))`;}
 authorize(actor:Principal,command:any):any{
  if(actor.role==='admin')return command;
  const reader=this.reader(actor),type=command.type;
  const require=(capability:Capability)=>this.security.requireCapability(actor,capability);
  if(type==='tags.list'&&command.includeHidden){require('manageHiddenTags');return command;}
  if(['tags.setCatalogHidden','tags.setPrivacy','tags.visibilityPreview'].includes(type)){require('manageHiddenTags');return command;}
  if(['roots.hiddenList','roots.setHidden'].includes(type)){require('manageHiddenDirectories');return command;}
  if(command.includeHidden||command.hiddenOnly||command.source?.includeHidden||command.source?.hiddenOnly){if(!actor.permissions.manageHiddenMedia)throw new Error('隐藏内容仅管理员或获授权账号可访问');}
  if(['media.hide','media.unhide','media.hiddenReasons'].includes(type)){require('manageHiddenMedia');reader.assertMedia(command.mediaIds??[command.id]);return command;}
  const ids=command.mediaIds??(type.startsWith('media.')&&typeof command.id==='string'?[command.id]:[]);
  if(ids.length)reader.assertMedia(ids);
  if(type.startsWith('albums.')&&command.id)reader.assertAlbum(command.id);
  if(command.albumId)reader.assertAlbum(command.albumId);
  if(command.source?.scope==='album')reader.assertAlbum(command.source.id);
  if(readCommands.has(type))return command;
  if(type==='access.external'||type==='media.delivery'){
   require('download');require('export');if(type==='media.delivery'||['copy','copy-original','drag'].includes(command.action))require('copy');reader.assertMedia(command.mediaIds,true);return command;
  }
  if(['media.setTags','media.addTag','media.removeTag'].includes(type)){require('editTags');for(const path of command.paths??[])this.assertTagNames([],path);if(type!=='media.removeTag')this.assertTagNames(command.tagNames??[command.tagName],command.pathIds);return command;}
  if(type==='media.attributes'){require('editMetadata');return command;}
  if(['albums.create','albums.update','albums.addMedia','albums.removeMedia','albums.setCover'].includes(type)){require('editAlbums');if(command.mediaId)reader.assertMedia([command.mediaId]);if(type==='albums.addMedia'){this.assertTags(ordinaryAlbumTagIds(this.db,command.id));for(const path of ordinaryAlbumTagPaths(this.db,command.id))this.assertTagNames([],path);}return command;}
  if(type==='jobs.start'){
   if(command.kind==='visibility'&&!command.syncOnly&&!command.rootId){require('manageHiddenMedia');if(!command.mediaIds?.length)throw new Error('请选择要处理的媒体');reader.assertMedia(command.mediaIds);return command;}
   const permission=({tags:'editTags',delete:'deleteMedia',export:'export'} as const)[command.kind as 'tags'|'delete'|'export'];if(!permission||command.rootId||command.cleanup)throw new Error('此任务仅管理员可执行');require(permission);
   if(command.kind==='export'){require('download');if(command.albumId)reader.assertAlbum(command.albumId,true);const ids=command.mediaIds??reader.read({type:'media.playlist',source:{scope:'album',id:command.albumId,query:''}}).value as string[];if(!ids?.length)throw new Error('请选择要导出的媒体');reader.assertMedia(ids,true);return {...command,mediaIds:ids};}
   if(!command.mediaIds?.length)throw new Error('请选择要处理的媒体');reader.assertMedia(command.mediaIds);if(command.kind==='tags'&&command.tagAction!=='remove')this.assertTagNames([command.tagName],command.pathIds);return command;
  }
  if(['tasks.list','tasks.page','tasks.activity','jobs.result','jobs.control','tasks.retryThumbnail'].includes(type)){
   if(command.id){const owner=this.db.prepare('SELECT account_id FROM task_actors WHERE task_id=?').get(command.id) as {account_id:string}|undefined;if(owner?.account_id!==actor.id)throw new Error('只能访问自己的任务');if((type==='jobs.result'||type==='tasks.retryThumbnail'||type==='jobs.control'&&!['pause','cancel'].includes(command.action))&&!reader.db.prepare(`SELECT 1 ${this.taskWhere()} AND t.id=?`).get(actor.id,command.id))throw new Error('任务包含当前账号不可访问的内容');if(type==='tasks.retryThumbnail'||type==='jobs.control'&&!['pause','cancel'].includes(command.action))this.assertJob(command.id);}
   return command;
  }
  if(type==='organization.settings'||type==='trash.expired')return command;
  throw new Error('此操作仅管理员可用');
 }
 assertJob(id:string,mediaId?:string){
  const actor=this.security.jobActor(id);if(!actor||actor.role==='admin')return;
  const task=this.db.prepare('SELECT kind,payload_json AS payload FROM tasks WHERE id=?').get(id) as {kind:string;payload:string}|undefined;
  const permission=({tags:'editTags',delete:'deleteMedia',export:'export',visibility:'manageHiddenMedia'} as const)[task?.kind as 'tags'|'delete'|'export'|'visibility'];
  if(permission)this.security.requireCapability(actor,permission);else if(task?.kind!=='thumbnail'&&task?.kind!=='video-preview')throw new Error('当前账号不能继续此任务');
  if(task?.kind==='export')this.security.requireCapability(actor,'download');
  if(task?.kind==='tags'){const options=JSON.parse(task.payload).options;if(options?.rootId)throw new Error('此任务仅管理员可执行');if(options?.tagAction!=='remove')this.assertTagNames([options.tagName],options.pathIds);}
  if(mediaId)this.reader(actor).assertMedia([mediaId],task?.kind==='export');
 }
 read(actor:Principal,command:any){
  if(actor.role==='admin'||command.type==='tags.list'&&command.includeHidden||['tags.setCatalogHidden','tags.setPrivacy','tags.visibilityPreview','roots.hiddenList','roots.setHidden'].includes(command.type))return {handled:false};
  if(command.type==='organization.settings')return {handled:true,value:{idleSlideshowMinutes:0}};
  if(command.type==='trash.expired')return {handled:true,value:[]};
  if(['tasks.list','tasks.page','tasks.activity'].includes(command.type)){
   const where=this.taskWhere(),db=this.reader(actor).db;
   if(command.type==='tasks.activity')return {handled:true,value:{active:(db.prepare(`SELECT COUNT(*) AS n ${where} AND t.status IN('running','queued')`).get(actor.id) as {n:number}).n}};
   const filter=command.filter==='pending'?" AND t.status IN('running','queued','paused')":command.filter==='completed'?" AND t.status='completed'":command.filter==='failed'?" AND t.status='failed'":'';
   const total=(db.prepare(`SELECT COUNT(*) AS n ${where}${filter}`).get(actor.id) as {n:number}).n;
   const items=db.prepare(`SELECT t.id,t.kind,t.status,t.processed,t.total,t.error_message AS errorMessage,t.payload_json AS payloadJson,t.created_at AS createdAt,t.updated_at AS updatedAt ${where}${filter} ORDER BY t.created_at DESC,t.id LIMIT ? OFFSET ?`).all(actor.id,command.limit??50,command.offset??0);
   return {handled:true,value:command.type==='tasks.list'?items:{total,items}};
  }
  return this.reader(actor).read(command);
 }
}
