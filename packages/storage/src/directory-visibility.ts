import type {LuminaDatabase} from './index.js';
import {refreshMediaStats} from './repository.js';
export function directoryHiddenSql(alias='m'){
 const file=`lower(replace(${alias}.absolute_path,char(92),'/'))`,root="lower(rtrim(replace(hr.absolute_path,char(92),'/'),'/'))";
 return `EXISTS(SELECT 1 FROM hidden_directories hd JOIN library_roots hr ON hr.id=hd.root_id WHERE ${file}=${root} OR substr(${file},1,length(${root})+1)=${root}||'/')`;
}
export function setDirectoryHidden(db:LuminaDatabase,id:string,hidden:boolean){
 if(!db.prepare('SELECT 1 FROM library_roots WHERE id=?').get(id))throw new Error('目录不存在');
 db.transaction(()=>{
  if(hidden)db.prepare('INSERT OR IGNORE INTO hidden_directories(root_id) VALUES(?)').run(id);else db.prepare('DELETE FROM hidden_directories WHERE root_id=?').run(id);
  refreshMediaStats(db);
 })();
}

export function initializeDirectoryVisibility(db:LuminaDatabase){
 const file="lower(replace(m.absolute_path,char(92),'/'))",root="lower(rtrim(replace(r.absolute_path,char(92),'/'),'/'))";
 const sync="COALESCE((SELECT json_extract(value_json,'$.syncHidden') FROM settings WHERE key='organization'),0)=1",tracked="EXISTS(SELECT 1 FROM media_details d WHERE d.media_id=m.id AND json_type(d.metadata_json,'$.windowsHiddenOriginal') IN('true','false'))";
 for(const operation of ['INSERT','DELETE']){const row=operation==='INSERT'?'NEW':'OLD';db.exec(`CREATE TRIGGER IF NOT EXISTS queue_windows_hidden_directory_${operation.toLowerCase()} AFTER ${operation} ON hidden_directories BEGIN INSERT OR IGNORE INTO windows_visibility_queue(media_id) SELECT m.id FROM media m JOIN library_roots r ON r.id=${row}.root_id WHERE (${sync} OR ${tracked}) AND (${file}=${root} OR substr(${file},1,length(${root})+1)=${root}||'/');END;`);}
 db.exec(`CREATE TRIGGER IF NOT EXISTS queue_windows_hidden_directory_new_media AFTER INSERT ON media WHEN ${sync} BEGIN INSERT OR IGNORE INTO windows_visibility_queue(media_id) SELECT m.id FROM media m WHERE m.id=NEW.id AND ${directoryHiddenSql()};END;`);
}
