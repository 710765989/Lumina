import type {LuminaDatabase} from './index.js';
import {indexedPathKey} from './media-path-identity.js';
import {deleteMediaSearchIndex} from './media-search-index.js';
type Row={id:string;path:string;identity:string|null;metadata:string;missing:number;fingerprint:string;size:number;modified:number};

/** This compatibility repair needs only indexed paths and recorded filesystem
 * identities. It does not read, move or delete any original media or cache file. */
export function migrateMediaPathAliases(db:LuminaDatabase){
 db.exec('CREATE TABLE IF NOT EXISTS media_id_redirects(alias_id TEXT PRIMARY KEY,media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE)');
 if(process.platform!=='win32')return {groups:0,removed:0};
 const supported=new Set(['albums','album_media','media_tags','hidden_media','media_details','live_photo_cache','similarity_features','trash_entries','directory_media_tags','directory_album_media','media_search_rows','media_tag_paths','tag_visibility_exceptions','windows_visibility_queue','media_id_redirects']);
 for(const table of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {name:string}[]){
  if(supported.has(table.name))continue;
  if((db.prepare(`PRAGMA foreign_key_list("${table.name.replaceAll('"','""')}")`).all() as {table:string}[]).some(key=>key.table==='media'))return {groups:0,removed:0};
 }
 const rows=db.prepare(`SELECT m.id,m.absolute_path AS path,d.file_identity AS identity,'{}' AS metadata,COALESCE(d.missing,0) AS missing,m.fingerprint,m.size_bytes AS size,m.modified_at_ms AS modified FROM media m LEFT JOIN media_details d ON d.media_id=m.id ORDER BY m.created_at,m.id`).all() as Row[];
 const groups=new Map<string,Row[]>();
 for(const row of rows){const key=indexedPathKey(row.path);const group=groups.get(key)??[];group.push(row);groups.set(key,group);}
 const tableExists=(name:string)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
 const redirects=new Map<string,string>(),affectedTasks=new Set<string>();let mergedGroups=0;
 const copy=(table:string,column:string,from:string,to:string)=>{
  const columns=(db.prepare(`PRAGMA table_info("${table}")`).all() as {name:string}[]).map(row=>row.name),names=columns.map(name=>`"${name}"`).join(',');
  db.prepare(`INSERT OR IGNORE INTO "${table}"(${names}) SELECT ${columns.map(name=>name===column?'?':`"${name}"`).join(',')} FROM "${table}" WHERE "${column}"=?`).run(to,from);
 };
 db.transaction(()=>{
  for(const group of groups.values()){
   if(group.length<2)continue;
   const spellingRank=(row:Row)=>/^\\\\\?\\/u.test(row.path)?2:row.path.includes('/')?1:0;
   group.sort((a,b)=>spellingRank(a)-spellingRank(b));
   // Case-sensitive Windows directories can contain distinct A.jpg / a.jpg.
   // Unknown, conflicting or absent file identities are never merged by name.
   if(!group[0]!.identity||group[0]!.identity.endsWith(':0')||group.some(row=>row.identity!==group[0]!.identity||row.size!==group[0]!.size||row.modified!==group[0]!.modified))continue;
   const ids=JSON.stringify(group.map(row=>row.id));
   if(db.prepare('SELECT 1 FROM trash_entries WHERE media_id IN(SELECT value FROM json_each(?))').get(ids)||db.prepare('SELECT 1 FROM vault_items WHERE source_media_id IN(SELECT value FROM json_each(?))').get(ids))continue;
   for(const row of group)row.metadata=(db.prepare('SELECT metadata_json AS value FROM media_details WHERE media_id=?').get(row.id) as {value:string}).value;
   const target=group[0]!,metadata:Record<string,any>={};
   db.prepare("INSERT OR IGNORE INTO media_tag_origins(media_id,tag_id,source) SELECT media_id,tag_id,'user' FROM media_tags WHERE media_id IN(SELECT value FROM json_each(?))").run(ids);
   for(const row of [...group].reverse())Object.assign(metadata,JSON.parse(row.metadata));
   if(group.some(row=>JSON.parse(row.metadata).favorite===true))metadata.favorite=true;
   const rating=Math.max(...group.map(row=>Number(JSON.parse(row.metadata).rating)||0));if(rating)metadata.rating=rating;
   // Hidden-tag exceptions are retained only when all aliases had the same
   // exception, so merging cannot reveal content hidden by another alias.
   const exceptions=db.prepare('SELECT tag_id AS id FROM tag_visibility_exceptions WHERE media_id IN(SELECT value FROM json_each(?)) GROUP BY tag_id HAVING COUNT(*)=?').all(ids,group.length) as {id:string}[];
   db.prepare('DELETE FROM tag_visibility_exceptions WHERE media_id IN(SELECT value FROM json_each(?))').run(ids);
   for(const row of exceptions)db.prepare('INSERT INTO tag_visibility_exceptions(media_id,tag_id) VALUES(?,?)').run(target.id,row.id);
   db.prepare('DELETE FROM live_photo_cache WHERE media_id IN(SELECT value FROM json_each(?)) OR companion_id IN(SELECT value FROM json_each(?))').run(ids,ids);
   db.prepare('DELETE FROM similarity_features WHERE media_id IN(SELECT value FROM json_each(?))').run(ids);
   db.prepare(`UPDATE media SET captured_at_ms=COALESCE(captured_at_ms,(SELECT captured_at_ms FROM media WHERE id IN(SELECT value FROM json_each(?)) AND captured_at_ms IS NOT NULL ORDER BY updated_at DESC LIMIT 1)),created_at=(SELECT MIN(created_at) FROM media WHERE id IN(SELECT value FROM json_each(?))),updated_at=(SELECT MAX(updated_at) FROM media WHERE id IN(SELECT value FROM json_each(?))) WHERE id=?`).run(ids,ids,ids,target.id);
   db.prepare('UPDATE media_details SET metadata_json=?,missing=? WHERE media_id=?').run(JSON.stringify(metadata),Math.min(...group.map(row=>row.missing)),target.id);
   for(const alias of group.slice(1)){
    for(const table of ['album_media','media_tags','media_tag_paths','directory_media_tags','directory_album_media','hidden_media','windows_visibility_queue'])copy(table,'media_id',alias.id,target.id);
    db.prepare('UPDATE directory_album_media SET owned=0 WHERE media_id=? AND album_id IN(SELECT album_id FROM directory_album_media WHERE media_id=? AND owned=0)').run(target.id,alias.id);
    // Copy origins after their parent media_tags rows, preserving manual edits.
    copy('media_tag_origins','media_id',alias.id,target.id);
    db.prepare("UPDATE media_tag_origins SET source='user' WHERE media_id=? AND tag_id IN(SELECT tag_id FROM media_tag_origins WHERE media_id=? AND source='user')").run(target.id,alias.id);
    db.prepare("UPDATE media_tag_paths SET source='user' WHERE media_id=? AND path_json IN(SELECT path_json FROM media_tag_paths WHERE media_id=? AND source='user')").run(target.id,alias.id);
    db.prepare('UPDATE albums SET manual_cover_media_id=? WHERE manual_cover_media_id=?').run(target.id,alias.id);
    db.prepare('UPDATE media_id_redirects SET media_id=? WHERE media_id=?').run(target.id,alias.id);
    db.prepare('INSERT OR REPLACE INTO media_id_redirects(alias_id,media_id) VALUES(?,?)').run(alias.id,target.id);
    // Historical/audit rows keep their recorded ids and filenames. Only work
    // that can still resume is retargeted to the surviving media identity.
    const taskIds=(db.prepare("SELECT j.task_id AS id FROM job_items j JOIN tasks t ON t.id=j.task_id WHERE j.media_id=? AND t.status IN('paused','queued','running','failed')").all(alias.id) as {id:string}[]).map(row=>row.id);
    for(const id of taskIds){
     affectedTasks.add(id);
     const old=db.prepare('SELECT status,output FROM job_items WHERE task_id=? AND media_id=?').get(id,alias.id) as {status:string;output:string|null};
     db.prepare('UPDATE OR IGNORE job_items SET media_id=?,fingerprint=? WHERE task_id=? AND media_id=?').run(target.id,target.fingerprint,id,alias.id);
     // When both aliases were in one task, completed physical work wins.
     if(old.status==='completed')db.prepare("UPDATE job_items SET status='completed',error=NULL,output=COALESCE(output,?) WHERE task_id=? AND media_id=?").run(old.output,id,target.id);
     db.prepare('DELETE FROM job_items WHERE task_id=? AND media_id=?').run(id,alias.id);
     db.prepare("UPDATE tasks SET total=(SELECT COUNT(*) FROM job_items WHERE task_id=?),processed=(SELECT COUNT(*) FROM job_items WHERE task_id=? AND status<>'pending') WHERE id=?").run(id,id,id);
    }
    const key=`media-cache:${target.id}`,oldKey=`media-cache:${alias.id}`;
    const caches=db.prepare('SELECT value_json AS value FROM settings WHERE key IN(?,?)').all(key,oldKey) as {value:string}[];
    if(caches.length){const names=[...new Set(caches.flatMap(row=>JSON.parse(row.value) as string[]))];db.prepare('INSERT OR REPLACE INTO settings(key,value_json) VALUES(?,?)').run(key,JSON.stringify(names));db.prepare('DELETE FROM settings WHERE key=?').run(oldKey);}
    deleteMediaSearchIndex(db,alias.id);db.prepare('DELETE FROM media WHERE id=?').run(alias.id);redirects.set(alias.id,target.id);
   }
   mergedGroups++;
  }
  const resolve=(id:string)=>redirects.get(id)??id;
  // Keep persisted shares and resumable previews pointed at surviving ids.
  if(redirects.size){
   if(tableExists('lan_shares'))for(const row of db.prepare('SELECT id,media_json AS value FROM lan_shares').all() as {id:string;value:string}[]){const before=JSON.parse(row.value) as string[],after=[...new Set(before.map(resolve))];if(JSON.stringify(before)!==JSON.stringify(after))db.prepare('UPDATE lan_shares SET media_json=? WHERE id=?').run(JSON.stringify(after),row.id);}
   if(tableExists('lan_uploads'))for(const [alias,id] of redirects)db.prepare('UPDATE lan_uploads SET media_id=? WHERE media_id=?').run(id,alias);
   for(const task of db.prepare("SELECT id,kind,payload_json AS payload FROM tasks WHERE status IN('paused','queued','running','failed') AND json_valid(payload_json)").all() as {id:string;kind:string;payload:string}[]){
    const payload=JSON.parse(task.payload);if(!payload||typeof payload!=='object')continue;
    const planChanged=payload.context?.keepers?.some((group:any)=>redirects.has(group.keep)||group.removeIds?.some((id:string)=>redirects.has(id)))||Object.keys(payload.context?.windowsTargets??{}).some(id=>redirects.has(id));
    const changed=redirects.has(payload.mediaId)||affectedTasks.has(task.id)||planChanged;if(!changed)continue;
    // A cached preview checkpoint or a duplicate-removal plan refers to the old
    // identity. Never let a stale keeper plan delete its now-identical keeper.
    if(['share-preview','video-preview','thumbnail'].includes(task.kind)||payload.context?.keepers?.length||payload.context?.windowsTargets){
     payload.info={...payload.info,superseded:true};
     db.prepare("UPDATE tasks SET status='cancelled',error_message='重复文件索引已合并，请重新发起此操作',payload_json=? WHERE id=?").run(JSON.stringify(payload),task.id);continue;
    }
    if(payload.mediaId)payload.mediaId=resolve(payload.mediaId);
    if(Array.isArray(payload.options?.mediaIds))payload.options.mediaIds=[...new Set(payload.options.mediaIds.map(resolve))];
    db.prepare('UPDATE tasks SET payload_json=? WHERE id=?').run(JSON.stringify(payload),task.id);
   }
   for(const row of db.prepare('SELECT album_id AS id,rule_json AS value FROM smart_albums').all() as {id:string;value:string}[]){const rule=JSON.parse(row.value);if(Array.isArray(rule.excludedMediaIds)){rule.excludedMediaIds=[...new Set(rule.excludedMediaIds.map(resolve))];db.prepare('UPDATE smart_albums SET rule_json=? WHERE album_id=?').run(JSON.stringify(rule),row.id);}}
   db.prepare("DELETE FROM settings WHERE key IN('media_stats','cache-inventory-revision')").run();
   db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('media-path-alias-repair',?)").run(JSON.stringify({groups:mergedGroups,removed:redirects.size}));
  }
 })();
 return {groups:mergedGroups,removed:redirects.size};
}
