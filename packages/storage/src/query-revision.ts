import type {LuminaDatabase} from './index.js';
// Only changes to library content invalidate expensive indexed read models.
// Task progress, audit, UI preferences and cache bookkeeping do not.
export function initializeQueryRevision(db:LuminaDatabase){
 db.exec("CREATE TABLE IF NOT EXISTS library_query_revision(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL);INSERT OR IGNORE INTO library_query_revision VALUES(1,0)");
 for(const table of ['album_tag_paths','media_tag_paths','media','media_details','media_tags','tag_edges','tags','tag_options','tag_catalog_hidden','tag_visibility_exceptions','hidden_media','trash_entries','library_roots','hidden_directories','albums','album_media','album_tags','smart_albums','album_privacy'])for(const operation of ['INSERT','UPDATE','DELETE']){
  let when='';
  if(table==='media_details'){
   const row=operation==='DELETE'?'OLD':'NEW';when=operation==='UPDATE'?' WHEN NEW.metadata_json IS NOT OLD.metadata_json OR NEW.missing IS NOT OLD.missing OR NEW.file_identity IS NOT OLD.file_identity':` WHEN ${row}.metadata_json<>'{}' OR ${row}.missing<>0 OR ${row}.file_identity IS NOT NULL`;
   const name=`library_revision_${table}_${operation.toLowerCase()}`,old=db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?").get(name) as {sql:string}|undefined;
   if(old&&!old.sql.includes(when.trim()))db.exec(`DROP TRIGGER ${name}`);
  }
  db.exec(`CREATE TRIGGER IF NOT EXISTS library_revision_${table}_${operation.toLowerCase()} AFTER ${operation} ON ${table}${when} BEGIN UPDATE library_query_revision SET revision=revision+1 WHERE id=1;END;`);
 }
 // Staging/removing a vault source changes visibility before its original is
 // deleted/restored. Progress and encrypted metadata updates do not.
 for(const operation of ['INSERT','DELETE','UPDATE'])db.exec(`CREATE TRIGGER IF NOT EXISTS library_revision_vault_items_${operation.toLowerCase()} AFTER ${operation} ON vault_items ${operation==='UPDATE'?'WHEN NEW.source_media_id IS NOT OLD.source_media_id':''} BEGIN UPDATE library_query_revision SET revision=revision+1 WHERE id=1;END;`);
}
export function queryRevision(db:LuminaDatabase){return (db.prepare('SELECT revision FROM main.library_query_revision WHERE id=1').get() as {revision:number}).revision;}

// Derived Live Photo pairs only invalidate readers that collapse/filter pairs.
const liveRevisions=new WeakMap<LuminaDatabase,number>();
export function livePhotoRevision(db:LuminaDatabase){return liveRevisions.get(db)??0;}
export function noteLivePhotoChange(db:LuminaDatabase){liveRevisions.set(db,livePhotoRevision(db)+1);}
