import {mediaTagAssignments,smartRuleJsonSql} from '@lumina/storage';
import {mediaAlbumReferences,revealAlbumMedia} from '@lumina/storage';
import {selectedAlbumScope} from '@lumina/contracts';
import {invalidateSmartAlbumMatch} from '@lumina/storage';
import {accountAlbumPolicy} from '@lumina/storage';
import {diagnosticStep} from './account-diagnostics.js';
import {matchesSearch,type PublicAccount} from '@lumina/contracts';
import {readOnlyDatabase,livePhotoRevision,queryRevision,visibleSql,tagFamilySql,albumRule,albumMembers,albumContains,albumSummary,getAlbum,listAlbums,listMedia,searchMedia,searchMediaIds,searchPlaybackIds,searchMediaStats,mediaTimeline,libraryFormats,tagDetails,tagCatalog,rawMedia,listMediaTags,mediaCardTags,albumPrivacyMap,directoryHiddenSql,readMediaRows,mediaColumns,mediaOrder,mediaSortValue,type LuminaDatabase} from '@lumina/storage';
import {createHash} from 'node:crypto';
const qualify=(sql:string)=>sql.replace(/(?<![.\w])(media_details|trash_entries|library_roots|hidden_media|media_tag_paths|media_tag_origins|media_tags|tag_edges|tags|tag_options|tag_visibility_exceptions|hidden_directories)\b/gu,'main.$1');
// Every account reads through its own connection and TEMP views. The main
// connection and background workers never inherit a mutable global filter.
export class AccountReader{
 readonly db:LuminaDatabase;
 private revision=-1;
 private policyVersion=-1;
 private readonly visibleQuery:ReturnType<LuminaDatabase['prepare']>;
 private readonly albumQuery:ReturnType<LuminaDatabase['prepare']>;
 private playbackList?:{key:string;ids:string[]};
 constructor(private source:LuminaDatabase,readonly accountId:string,private readonly options:{publicOnly?:boolean}={}){
  const file=(source.pragma('database_list') as {name:string;file:string}[]).find(row=>row.name==='main')?.file;if(!file)throw new Error('本地账号需要使用持久化数据库');
  const db=this.db=readOnlyDatabase(file);
  db.function('lumina_matches',{deterministic:true},(text,query)=>matchesSearch(String(text??''),String(query??''))?1:0);
  db.function('lumina_matches_locale',(text,query,language)=>matchesSearch(String(text??''),String(query??''),language==='en'?'en':language==='ja'?'ja':'zh-CN')?1:0);
  db.function('lumina_stem',{deterministic:true},(value)=>{const text=String(value??'').replaceAll('\\','/').split('/').pop()??'';const at=text.lastIndexOf('.');return (at>0?text.slice(0,at):text).toLocaleLowerCase();});
  db.exec('CREATE TEMP TABLE current_account(id TEXT PRIMARY KEY)');db.prepare('INSERT INTO current_account VALUES(?)').run(accountId);
  db.exec(`CREATE TEMP VIEW all_tag_families AS ${qualify(tagFamilySql)};CREATE TEMP TABLE album_policy(mode TEXT);INSERT INTO album_policy VALUES('all');CREATE TEMP TABLE selected_albums(id TEXT PRIMARY KEY);CREATE TEMP TABLE selected_export_albums(id TEXT PRIMARY KEY);CREATE TEMP TABLE selected_catalog(id TEXT PRIMARY KEY);CREATE TEMP TABLE selected_navigation(id TEXT PRIMARY KEY);CREATE TEMP TABLE scope_media(id TEXT PRIMARY KEY);`);
  for(const [scope,condition] of [['denied','can_view=0'],['no_export','can_export=0 OR can_view=0']] as const){
   db.exec(`CREATE TEMP VIEW ${scope}_legacy_albums AS WITH RECURSIVE blocked(id) AS (
    SELECT album_id FROM main.account_album_acl WHERE account_id=(SELECT id FROM current_account) AND (${condition})
    UNION SELECT a.id FROM main.albums a JOIN blocked b ON a.parent_id=b.id
   ) SELECT id FROM blocked;
   CREATE TEMP TABLE ${scope}_media(id TEXT PRIMARY KEY);
   CREATE TEMP VIEW ${scope}_legacy_media_source AS
    SELECT am.media_id AS id FROM main.album_media am WHERE am.album_id IN(SELECT id FROM ${scope}_legacy_albums)
    UNION SELECT DISTINCT mt.media_id AS id FROM main.smart_albums s JOIN main.media_tags mt JOIN all_tag_families seed ON seed.id=mt.tag_id JOIN main.media m ON m.id=mt.media_id
    WHERE s.album_id IN(SELECT id FROM ${scope}_legacy_albums) AND seed.ancestor IN(SELECT value FROM json_each(s.rule_json,'$.tags') UNION SELECT json_extract(value,'$.tagId') FROM json_each(s.rule_json,'$.tagFilters')) AND ${qualify(smartRuleJsonSql('s.rule_json'))};
   `);
  }
  for(const scope of ['denied','no_export']){
   db.exec(`CREATE TEMP VIEW ${scope}_albums AS SELECT id FROM ${scope}_legacy_albums WHERE (SELECT mode FROM album_policy)='all' UNION SELECT a.id FROM main.albums a WHERE (SELECT mode FROM album_policy)='selected' AND a.id NOT IN(SELECT id FROM ${scope==='denied'?'selected_catalog':'selected_export_albums'});`);
   const original=(db.prepare("SELECT sql FROM temp.sqlite_master WHERE name=?").get(scope+'_legacy_media_source') as {sql:string}).sql;
   db.exec(original.replace('CREATE VIEW '+scope+'_legacy_media_source','CREATE TEMP VIEW '+scope+'_selected_media_source').replaceAll('FROM '+scope+'_legacy_albums','FROM '+(scope==='denied'?'selected_albums':'selected_export_albums')));
  }
  const hiddenCapability=(key:string)=>options.publicOnly?'0':`COALESCE((SELECT json_extract(permissions_json,'$.${key}') FROM main.accounts WHERE id=(SELECT id FROM current_account)),0)`;
  db.exec(`CREATE TEMP TABLE readable_media(id TEXT PRIMARY KEY);
   CREATE TEMP TABLE account_private_albums(id TEXT PRIMARY KEY,hidden INTEGER,vault_group_id TEXT);
   CREATE TEMP TABLE encrypted_album_media(id TEXT PRIMARY KEY);
   CREATE TEMP TABLE account_album_catalog(id TEXT PRIMARY KEY);
   CREATE TEMP TABLE account_tag_catalog(id TEXT PRIMARY KEY);
   CREATE TEMP VIEW readable_media_source AS SELECT m.id FROM temp.scope_media scope CROSS JOIN main.media m ON m.id=scope.id WHERE ${qualify(visibleSql('m',true))} AND (${hiddenCapability('manageHiddenMedia')}=1 OR (${qualify(visibleSql())})) AND m.id NOT IN(SELECT id FROM denied_media);
   CREATE TEMP VIEW media AS SELECT m.* FROM main.media m JOIN temp.readable_media allowed ON allowed.id=m.id WHERE m.id NOT IN(SELECT id FROM temp.encrypted_album_media) AND NOT EXISTS(SELECT 1 FROM main.vault_items v WHERE v.source_media_id=m.id);
   CREATE TEMP VIEW account_album_catalog_source AS SELECT a.id FROM main.albums a WHERE a.id NOT IN(SELECT id FROM denied_albums) AND a.id NOT IN(SELECT id FROM temp.account_private_albums WHERE vault_group_id IS NOT NULL OR hidden=1 AND ${hiddenCapability('manageHiddenMedia')}=0) AND (${hiddenCapability('manageHiddenDirectories')}=1 OR ${hiddenCapability('manageHiddenMedia')}=1 OR a.id NOT IN(SELECT da.album_id FROM main.directory_albums da JOIN main.library_roots m ON m.id=da.root_id WHERE ${qualify(directoryHiddenSql())}));
   CREATE TEMP VIEW albums AS SELECT a.* FROM main.albums a JOIN temp.account_album_catalog allowed ON allowed.id=a.id;
   CREATE TEMP VIEW album_media AS SELECT am.* FROM main.album_media am JOIN media m ON m.id=am.media_id JOIN albums a ON a.id=am.album_id;
   CREATE TEMP VIEW smart_albums AS SELECT s.* FROM main.smart_albums s JOIN albums a ON a.id=s.album_id;
   CREATE TEMP VIEW media_tags AS SELECT mt.* FROM main.media_tags mt JOIN media m ON m.id=mt.media_id;
   CREATE TEMP VIEW media_tag_paths AS SELECT p.* FROM main.media_tag_paths p JOIN media m ON m.id=p.media_id;
   CREATE TEMP VIEW media_tag_origins AS SELECT o.* FROM main.media_tag_origins o JOIN media m ON m.id=o.media_id;
   CREATE TEMP VIEW account_tag_catalog_source AS WITH source(id) AS(
    SELECT mt.tag_id FROM main.media_tags mt JOIN media m ON m.id=mt.media_id
    UNION SELECT f.ancestor FROM main.media_tags mt JOIN media m ON m.id=mt.media_id LEFT JOIN main.media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id JOIN all_tag_families f ON f.id=mt.tag_id WHERE COALESCE(o.source,'user')<>'ancestor'
   ) SELECT source.id FROM source WHERE (${hiddenCapability('manageHiddenTags')}=1 OR NOT EXISTS(SELECT 1 FROM all_tag_families hidden JOIN main.tag_catalog_hidden h ON h.tag_id=hidden.ancestor WHERE hidden.id=source.id));
   CREATE TEMP VIEW tags AS SELECT t.* FROM main.tags t JOIN temp.account_tag_catalog allowed ON allowed.id=t.id;
   CREATE TEMP VIEW tag_edges AS SELECT e.* FROM main.tag_edges e JOIN tags p ON p.id=e.parent_id JOIN tags c ON c.id=e.child_id;
   CREATE TEMP VIEW tag_options AS SELECT o.* FROM main.tag_options o JOIN tags t ON t.id=o.tag_id;
   CREATE TEMP VIEW media_details AS SELECT d.* FROM main.media_details d JOIN media m ON m.id=d.media_id;`);
  db.pragma('query_only=ON');
  this.refresh();
  this.visibleQuery=db.prepare('SELECT 1 FROM media WHERE id=?');this.albumQuery=db.prepare('SELECT 1 FROM albums WHERE id=?');
 }
 // Reuse indexed ACL sets across thumbnails and reads. Only library content or
 // account policy changes rebuild them; the main database remains read-only.
 refresh(){
  const db=this.db,revision=queryRevision(db),policy=(db.prepare('SELECT policy_version AS version FROM main.accounts WHERE id=?').get(this.accountId) as {version:number}|undefined)?.version??-1;
  if(revision===this.revision&&policy===this.policyVersion)return;
  db.pragma('query_only=OFF');
  try{db.transaction(()=>{
   const policy=accountAlbumPolicy(db,this.accountId);db.prepare('UPDATE temp.album_policy SET mode=?').run(policy.mode);
   // Materialize content-wide decisions once. Expanding recursive album/tag
   // views inside every point lookup made warmed thumbnails and filmstrips slow.
   db.exec('DELETE FROM temp.account_private_albums;INSERT INTO temp.account_private_albums SELECT id,hidden,vault_group_id FROM main.album_private_tree;DELETE FROM temp.encrypted_album_media;INSERT INTO temp.encrypted_album_media SELECT DISTINCT am.media_id FROM main.album_media am JOIN temp.account_private_albums a ON a.id=am.album_id WHERE a.vault_group_id IS NOT NULL');
   for(const name of ['selected_albums','selected_export_albums','selected_catalog','selected_navigation','scope_media'])db.exec('DELETE FROM temp.'+name);
   if(policy.mode==='selected'){
    const albums=db.prepare('SELECT id,parent_id AS parentId FROM main.albums').all() as {id:string;parentId:string|null}[],scope=selectedAlbumScope(albums,policy.rules);
    for(const [name,ids] of [['selected_albums',scope.allowed],['selected_export_albums',scope.exportable],['selected_catalog',scope.catalog],['selected_navigation',scope.navigation]] as const)db.prepare('INSERT INTO temp.'+name+' SELECT value FROM json_each(?)').run(JSON.stringify([...ids]));
    db.exec('INSERT INTO temp.scope_media SELECT id FROM temp.denied_selected_media_source');
   }else db.exec('INSERT INTO temp.scope_media SELECT id FROM main.media');
   for(const scope of ['denied','no_export'])diagnosticStep(scope==='denied'?'acl-denied':'acl-export',()=>{
    db.exec(`DELETE FROM temp.${scope}_media`);
    if(policy.mode==='all')db.exec(`INSERT INTO temp.${scope}_media SELECT id FROM temp.${scope}_legacy_media_source`);
    else if(scope==='no_export')db.exec(`INSERT INTO temp.no_export_media SELECT id FROM temp.scope_media WHERE id NOT IN(SELECT id FROM temp.no_export_selected_media_source)`);
   });
   diagnosticStep('visible-media',()=>db.exec('DELETE FROM temp.readable_media;INSERT INTO temp.readable_media SELECT id FROM temp.readable_media_source'));
   db.exec('DELETE FROM temp.account_album_catalog;INSERT INTO temp.account_album_catalog SELECT id FROM temp.account_album_catalog_source;DELETE FROM temp.account_tag_catalog;INSERT INTO temp.account_tag_catalog SELECT id FROM temp.account_tag_catalog_source');
  })();this.revision=revision;this.policyVersion=policy;this.playbackList=undefined;invalidateSmartAlbumMatch(db);}
  finally{db.pragma('query_only=ON');}
 }
 visible(id:string){this.refresh();return Boolean(this.visibleQuery.get(id));}
 albumVisible(id:string){this.refresh();return Boolean(this.albumQuery.get(id));}
 exportable(id:string){return this.visible(id)&&!this.db.prepare('SELECT 1 FROM no_export_media WHERE id=?').get(id);}
 assertMedia(ids:readonly string[],exporting=false){
  if(!ids.length)return;this.refresh();
  const unique=new Set(ids),allowed=(this.db.prepare(`SELECT m.id FROM media m WHERE m.id IN(SELECT value FROM json_each(?)) ${exporting?'AND m.id NOT IN(SELECT id FROM temp.no_export_media)':''}`).all(JSON.stringify([...unique])) as {id:string}[]);
  if(allowed.length!==unique.size)throw new Error('媒体不可访问，或当前账号没有交付权限');
 }
 assertAlbum(id:string,exporting=false){if(!this.albumVisible(id)||exporting&&this.db.prepare('SELECT 1 FROM no_export_albums WHERE id=?').get(id))throw new Error('相册不可访问，或当前账号没有交付权限');}
 private albumRead?:{revision:number;policy:number;work:Promise<any[]>};
 async albums():Promise<any[]>{
  this.refresh();const revision=this.revision,policy=this.policyVersion;
  if(this.albumRead?.revision===revision&&this.albumRead.policy===policy)return this.albumRead.work;
  const work=(async()=>{
   // Let session changes run before and between expensive album summaries.
   await new Promise<void>(resolve=>setImmediate(resolve));
   if(!this.db.open)throw new Error('账号或权限已变化，请重新操作');
   const navigation=new Set((this.db.prepare('SELECT id FROM temp.selected_navigation').all() as {id:string}[]).map(row=>row.id)),privacy=diagnosticStep('album-catalog',()=>albumPrivacyMap(this.db)),all=diagnosticStep('album-catalog',()=>listAlbums(this.db)),result=[];
   const visibility=this.options.publicOnly?'1':undefined;
   const summaries=this.options.publicOnly?new Map((this.db.prepare('SELECT am.album_id AS id,COUNT(*) AS mediaCount,COALESCE(SUM(m.size_bytes),0) AS sizeBytes FROM album_media am JOIN media m ON m.id=am.media_id GROUP BY am.album_id').all() as {id:string;mediaCount:number;sizeBytes:number}[]).map(row=>[row.id,row])):undefined;
   const publicCovers=this.options.publicOnly?new Map((this.db.prepare(`SELECT albumId,id FROM (SELECT am.album_id AS albumId,m.id,ROW_NUMBER() OVER(PARTITION BY am.album_id ORDER BY CASE WHEN m.kind='photo' THEN 0 ELSE 1 END,COALESCE(m.captured_at_ms,m.modified_at_ms) DESC,m.id) AS rank FROM album_media am JOIN media m ON m.id=am.media_id) WHERE rank=1`).all() as {albumId:string;id:string}[]).map(row=>[row.albumId,row.id])):undefined;
   for(const album of all){
    if(!this.db.open)throw new Error('账号或权限已变化，请重新操作');
    if(navigation.has(album.id)){result.push({...album,...privacy.get(album.id),kind:'folder',navigationOnly:true,manualCoverMediaId:null,cover:null,rule:undefined,mediaCount:0,sizeBytes:0,tagIds:[]});await new Promise<void>(resolve=>setImmediate(resolve));continue;}
    const rule=albumRule(this.db,album.id),cover=diagnosticStep('album-cover',()=>album.manualCoverMediaId&&albumContains(this.db,album.id,album.manualCoverMediaId,false,visibility)?rawMedia(this.db,album.manualCoverMediaId):publicCovers&&!rule?(publicCovers.has(album.id)?{id:publicCovers.get(album.id)!}:null):this.options.publicOnly?searchMedia(this.db,'',{albumId:album.id,kind:'photo',limit:1})[0]??searchMedia(this.db,'',{albumId:album.id,limit:1})[0]??null:albumMembers(this.db,album.id,1,0,true,undefined,visibility)[0]??null);
    result.push({...album,...privacy.get(album.id),manualCoverMediaId:cover?.id===album.manualCoverMediaId?album.manualCoverMediaId:null,kind:album.isFolder?'folder':rule?'smart':'ordinary',cover,rule,...diagnosticStep('album-summary',()=>{if(summaries){if(!rule)return {mediaCount:summaries.get(album.id)?.mediaCount??0,sizeBytes:summaries.get(album.id)?.sizeBytes??0};const stats=searchMediaStats(this.db,'',{albumId:album.id}) as {total:number;totalSizeBytes:number};return {mediaCount:stats.total,sizeBytes:stats.totalSizeBytes};}return albumSummary(this.db,album.id,visibility);}),tagIds:[]});
    await new Promise<void>(resolve=>setImmediate(resolve));
   }
   if(!this.db.open)throw new Error('账号或权限已变化，请重新操作');
   this.refresh();if(revision!==this.revision||policy!==this.policyVersion)return this.albums();
   return result.filter(album=>album.kind!=='smart'||album.mediaCount>0);
  })();this.albumRead={revision,policy,work};
  void work.catch(()=>{if(this.albumRead?.work===work)this.albumRead=undefined;});return work;
 }
 read(command:any):{handled:boolean;value?:unknown}{
  this.refresh();const db=this.db,kind=command.type;
  switch(kind){
   case 'roots.list':return {handled:true,value:[]};
   case 'health':return {handled:true,value:{journalMode:'wal',foreignKeys:1,mediaCount:(searchMediaStats(db,'') as {total:number}).total}};
   case 'media.list':return {handled:true,value:listMedia(db,command)};
   case 'media.search':return {handled:true,value:searchMedia(db,command.query,command)};
   case 'media.stats':return {handled:true,value:db.prepare(`SELECT COUNT(*) AS total,COALESCE(SUM(kind='photo'),0) AS photo,COALESCE(SUM(kind='video'),0) AS video,COALESCE(SUM(size_bytes),0) AS totalSizeBytes,COALESCE(SUM(CASE WHEN kind='photo' THEN size_bytes ELSE 0 END),0) AS photoSizeBytes,COALESCE(SUM(CASE WHEN kind='video' THEN size_bytes ELSE 0 END),0) AS videoSizeBytes FROM media m WHERE ${visibleSql()}`).get()};
   case 'media.filteredStats':return {handled:true,value:searchMediaStats(db,command.query,command)};
   case 'media.timeline':return {handled:true,value:mediaTimeline(db,command.query,command)};
   case 'media.formats':return {handled:true,value:libraryFormats(db,Boolean(command.hiddenOnly))};
   case 'media.cardTags':return {handled:true,value:mediaCardTags(db,command.mediaIds.filter((id:string)=>this.visible(id)))};
   case 'media.playlist':{const source=command.source,key=JSON.stringify(source)+':live:'+livePhotoRevision(this.source);if(this.playbackList?.key!==key)this.playbackList={key,ids:searchPlaybackIds(db,source.query??'',{...source,...source.scope==='album'?{albumId:source.id}:source.scope==='tag'?{tagId:source.id}:{}})};return {handled:true,value:this.playbackList.ids};}
   case 'media.playbackItems':{const rows=readMediaRows(db.prepare(`SELECT ${mediaColumns} FROM media m WHERE m.id IN(SELECT value FROM json_each(?))`).all(JSON.stringify(command.mediaIds))),byId=new Map(rows.map(row=>[row.id,row]));return {handled:true,value:command.mediaIds.map((id:string)=>byId.get(id)).filter(Boolean)};}
   case 'albums.list':return {handled:true,value:this.albums()};
   case 'albums.media':return {handled:true,value:searchMedia(db,command.query??'',{...command,albumId:command.id})};
   case 'albums.filteredStats':return {handled:true,value:searchMediaStats(db,command.query??'',{...command,albumId:command.id})};
   case 'albums.cover':case 'albums.defaultCover':return {handled:true,value:this.albums().then(albums=>albums.find(album=>album.id===command.id)?.cover??null)};
   case 'tags.list':if(command.includeHidden)throw new Error('此操作仅管理员可用');return {handled:true,value:tagCatalog(db)};
   case 'tags.media':return {handled:true,value:searchMedia(db,command.query??'',{...command,tagId:command.id})};
   case 'tags.filteredStats':return {handled:true,value:searchMediaStats(db,command.query??'',{...command,tagId:command.id})};
   case 'tags.recent':return {handled:true,value:tagCatalog(db).filter(tag=>!tag.directory).slice(0,10)};
   case 'tags.searchPreferences':return {handled:true,value:{order:'recent',recentIds:[]}};
   case 'media.tagSummary':return {handled:true,value:mediaTagAssignments(db,command.mediaIds)};
   case 'media.nameSuggestions':{const query=command.query;return {handled:true,value:(db.prepare(`SELECT DISTINCT file_name AS name FROM media m WHERE ${visibleSql()} AND lumina_matches_locale(file_name,?,?) ORDER BY name LIMIT ?`).all(query,command.searchLanguage??'zh-CN',command.limit??8))};}
   case 'media.albums':return {handled:true,value:mediaAlbumReferences(db,command.id)};
   case 'albums.reveal':return {handled:true,value:revealAlbumMedia(db,command.id,command.mediaId,command)};
   case 'media.details':{const media=rawMedia(db,command.id);return {handled:true,value:media?{...media,tags:listMediaTags(db,command.id),albums:db.prepare('SELECT a.id,a.name FROM albums a JOIN album_media am ON am.album_id=a.id WHERE am.media_id=?').all(command.id)}:null};}
   case 'media.tags':return {handled:true,value:listMediaTags(db,command.id)};
   case 'geo.places':{
    const rows=readMediaRows(db.prepare(`SELECT ${mediaColumns} FROM media m WHERE ${visibleSql()} ORDER BY ${mediaOrder(command.sortBy,command.sort)}`).all()),places=new Map<string,any>();let noLocation=0;
    for(const item of rows){const {country='',region='',city=''}=item.metadata;if(!city){noLocation++;continue;}const key=JSON.stringify([country,region,city]),place=places.get(key)??{country,region,city,count:0,samples:[],years:{},hash:createHash('sha256')};place.count++;if(place.samples.length<12)place.samples.push(item);const year=String(new Date(item.capturedAtMs??item.modifiedAtMs).getFullYear());place.years[year]=(place.years[year]??0)+1;place.hash.update(JSON.stringify([item.id,item.fingerprint]));places.set(key,place);}
    return {handled:true,value:{places:[...places.values()].map(({hash,...place})=>({...place,coverRevision:hash.digest('hex')})).sort((a,b)=>b.count-a.count),countries:new Set([...places.values()].map(place=>place.country)).size,cities:places.size,noLocation,pendingLocation:0,pendingOrganization:0,legacy:{albums:[],tags:[],mediaCount:0},runs:[]}};
   }
   case 'geo.coverCandidates':{
    const value=mediaSortValue(command.sortBy),cursor=command.cursor,comparison=command.sort==='asc'?'>':'<';const rows=readMediaRows(db.prepare(`SELECT ${mediaColumns},${value} AS coverSortValue FROM media m JOIN media_details gd ON gd.media_id=m.id WHERE ${visibleSql()} AND COALESCE(json_extract(gd.metadata_json,'$.country'),'')=? AND COALESCE(json_extract(gd.metadata_json,'$.region'),'')=? AND COALESCE(json_extract(gd.metadata_json,'$.city'),'')=? ${cursor?`AND (${value}${comparison}? OR (${value}=? AND m.id>?))`:''} ORDER BY ${mediaOrder(command.sortBy,command.sort)} LIMIT ?`).all(command.country,command.region,command.city,...(cursor?[cursor.value,cursor.value,cursor.id]:[]),command.limit+1));return {handled:true,value:{items:rows.slice(0,command.limit),hasMore:rows.length>command.limit}};
   }
   case 'geo.media':case 'geo.stats':case 'geo.timeline':case 'geo.ids':{const options={...command,place:{country:command.country,region:command.region,city:command.city,noLocation:command.noLocation}};return {handled:true,value:kind==='geo.media'?searchMedia(db,command.query??'',options):kind==='geo.stats'?searchMediaStats(db,command.query??'',options):kind==='geo.ids'?searchMediaIds(db,command.query??'',options):mediaTimeline(db,command.query??'',options)};}
   default:return {handled:false};
  }
 }
 close(){this.albumRead=undefined;this.playbackList=undefined;this.db.close();}
}
