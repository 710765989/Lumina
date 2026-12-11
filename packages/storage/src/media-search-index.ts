import type {LuminaDatabase} from './index.js';
import type {MediaRecord} from '@lumina/contracts';

// FTS5's media_id column is UNINDEXED. Keep an ordinary indexed row locator so
// replacing one document does not scan every search document. Build it lazily
// once for legacy libraries, without touching any original media or cache file.
const ready=new WeakSet<LuminaDatabase>();
function ensureLocator(db:LuminaDatabase){
 if(ready.has(db))return;
 if(db.prepare("SELECT 1 FROM settings WHERE key='media-search-row-locator-v1'").get()){if(!db.inTransaction)ready.add(db);return;}
 db.transaction(()=>{
  db.exec('CREATE TABLE IF NOT EXISTS media_search_rows(media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,search_rowid INTEGER NOT NULL UNIQUE,PRIMARY KEY(media_id,search_rowid))');
  if(!db.prepare("SELECT 1 FROM settings WHERE key='media-search-row-locator-v1'").get()){
   db.exec('DELETE FROM media_search_rows;INSERT INTO media_search_rows(media_id,search_rowid) SELECT f.media_id,f.rowid FROM media_fts f JOIN media m ON m.id=f.media_id');
   db.prepare("INSERT INTO settings(key,value_json) VALUES('media-search-row-locator-v1','true')").run();
  }
 })();
 // Do not cache readiness across a caller's outer transaction: it may roll back
 // the table creation or legacy backfill after this function returns.
 if(!db.inTransaction)ready.add(db);
}

export function deleteMediaSearchIndex(db:LuminaDatabase,id:string,newMedia=false){
 ensureLocator(db);
 const rows=db.prepare('SELECT search_rowid AS rowid FROM media_search_rows WHERE media_id=?').all(id) as {rowid:number}[];
 if(rows.length){
  let removed=0;const remove=db.prepare('DELETE FROM media_fts WHERE rowid=? AND media_id=?');for(const row of rows)removed+=remove.run(row.rowid,id).changes;
  // A retained older application may have replaced a document without updating
  // the locator. Verify each row's owner and fall back instead of leaving a
  // duplicate or deleting a row that has since been reused for another media.
  if(removed!==rows.length)db.prepare('DELETE FROM media_fts WHERE media_id=?').run(id);
  db.prepare('DELETE FROM media_search_rows WHERE media_id=?').run(id);
 }else if(!newMedia){
  // Legacy/direct writers may not have registered a document. Preserve their
  // compatibility, while normal writers and fresh scans never use this path.
  db.prepare('DELETE FROM media_fts WHERE media_id=?').run(id);
 }
}

export function syncMediaSearchIndex(db:LuminaDatabase,record:MediaRecord,newMedia=false){
 ensureLocator(db);
 db.transaction(()=>{
  deleteMediaSearchIndex(db,record.id,newMedia);
  const result=db.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)').run(record.id,`${record.absolutePath} ${record.kind}`);
  db.prepare('DELETE FROM media_search_rows WHERE search_rowid=?').run(result.lastInsertRowid);
  db.prepare('INSERT INTO media_search_rows(media_id,search_rowid) VALUES(?,?)').run(record.id,result.lastInsertRowid);
 })();
}
