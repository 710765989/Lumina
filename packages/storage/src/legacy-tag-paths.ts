import type {LuminaDatabase} from './index.js';
import {tagHierarchy} from './tag-hierarchy.js';

// Scope is optional so schema upgrades can convert the entire library, while
// restoring an old encrypted snapshot only touches the restored records.
export function migrateLegacyTagPaths(db:LuminaDatabase,scope?:{mediaIds?:readonly string[];albumIds?:readonly string[]}){
 const mediaScope=scope?.mediaIds===undefined?(scope?'0':'1'):'mt.media_id IN(SELECT value FROM json_each(?))';
 const albumScope=scope?.albumIds===undefined?(scope?'0':'1'):'a.album_id IN(SELECT value FROM json_each(?))';
 return db.transaction(()=>{
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS legacy_path_media(media_id TEXT,tag_id TEXT,source TEXT,PRIMARY KEY(media_id,tag_id));
   CREATE TEMP TABLE IF NOT EXISTS legacy_path_albums(album_id TEXT,tag_id TEXT,PRIMARY KEY(album_id,tag_id));
   DELETE FROM temp.legacy_path_media;DELETE FROM temp.legacy_path_albums;`);
  db.prepare(`INSERT INTO temp.legacy_path_media SELECT mt.media_id,mt.tag_id,COALESCE(o.source,'user') FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id WHERE ${mediaScope} AND COALESCE(o.source,'user')<>'ancestor'`).run(...(scope?.mediaIds===undefined?[]:[JSON.stringify(scope.mediaIds)]));
  db.prepare(`INSERT INTO temp.legacy_path_albums SELECT a.album_id,a.tag_id FROM album_tags a WHERE ${albumScope}`).run(...(scope?.albumIds===undefined?[]:[JSON.stringify(scope.albumIds)]));
  const media=(db.prepare('SELECT COUNT(*) AS n FROM temp.legacy_path_media').get() as {n:number}).n,albums=(db.prepare('SELECT COUNT(*) AS n FROM temp.legacy_path_albums').get() as {n:number}).n;
  if(!media&&!albums)return {media:0,albums:0,paths:0};
  // Validate before expanding. A broken graph rolls back the migration and its
  // schema marker together, leaving the old associations available for repair.
  tagHierarchy(db);
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS legacy_path_catalog(tag_id TEXT,path_json TEXT,PRIMARY KEY(tag_id,path_json));DELETE FROM temp.legacy_path_catalog;
   INSERT INTO temp.legacy_path_catalog WITH RECURSIVE paths(tag_id,path_json) AS(
    SELECT t.id,json_array(t.id) FROM tags t WHERE t.root_reference=1 OR NOT EXISTS(SELECT 1 FROM tag_edges e WHERE e.child_id=t.id)
    UNION ALL SELECT e.child_id,json_insert(p.path_json,'$[#]',e.child_id) FROM paths p JOIN tag_edges e ON e.parent_id=p.tag_id WHERE json_array_length(p.path_json)<5
   ) SELECT tag_id,path_json FROM paths;`);
  if(db.prepare(`SELECT 1 FROM(SELECT tag_id FROM temp.legacy_path_media UNION SELECT tag_id FROM temp.legacy_path_albums) legacy WHERE NOT EXISTS(SELECT 1 FROM temp.legacy_path_catalog p WHERE p.tag_id=legacy.tag_id) LIMIT 1`).get())throw new Error('旧标签层级不完整，标签路径迁移未完成');
  // Insert exact rows, including explicit parents; the interactive add helper
  // intentionally skips redundant parents and would lose that provenance here.
  const addedMedia=db.prepare(`INSERT OR IGNORE INTO media_tag_paths(media_id,tag_id,path_json,source) SELECT l.media_id,l.tag_id,p.path_json,l.source FROM temp.legacy_path_media l JOIN temp.legacy_path_catalog p ON p.tag_id=l.tag_id`).run().changes;
  const addedAlbums=db.prepare(`INSERT OR IGNORE INTO album_tag_paths(album_id,tag_id,path_json) SELECT l.album_id,l.tag_id,p.path_json FROM temp.legacy_path_albums l JOIN temp.legacy_path_catalog p ON p.tag_id=l.tag_id`).run().changes;
  // Reconcile set differences, avoiding delete/reinsert of every cached tag or
  // filling the Windows attribute queue when effective visibility is unchanged.
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS legacy_path_effective(media_id TEXT,tag_id TEXT,PRIMARY KEY(media_id,tag_id));DELETE FROM temp.legacy_path_effective;
   INSERT OR IGNORE INTO temp.legacy_path_effective SELECT p.media_id,j.value FROM media_tag_paths p,json_each(p.path_json) j WHERE p.media_id IN(SELECT media_id FROM temp.legacy_path_media);
   DELETE FROM media_tags WHERE media_id IN(SELECT media_id FROM temp.legacy_path_media) AND NOT EXISTS(SELECT 1 FROM temp.legacy_path_effective e WHERE e.media_id=media_tags.media_id AND e.tag_id=media_tags.tag_id);
   INSERT OR IGNORE INTO media_tags SELECT media_id,tag_id FROM temp.legacy_path_effective;
   INSERT INTO media_tag_origins(media_id,tag_id,source) SELECT media_id,tag_id,'ancestor' FROM temp.legacy_path_effective WHERE 1 ON CONFLICT(media_id,tag_id) DO UPDATE SET source='ancestor' WHERE source<>'ancestor';
   DELETE FROM album_tags WHERE EXISTS(SELECT 1 FROM temp.legacy_path_albums l WHERE l.album_id=album_tags.album_id AND l.tag_id=album_tags.tag_id);
   DELETE FROM temp.legacy_path_media;DELETE FROM temp.legacy_path_albums;DELETE FROM temp.legacy_path_catalog;DELETE FROM temp.legacy_path_effective;`);
  return {media,albums,paths:addedMedia+addedAlbums};
 })();
}
