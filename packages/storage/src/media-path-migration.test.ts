import {it,expect,beforeEach,afterEach} from 'vitest';
import {mkdtemp,rm,readdir} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import Database from 'better-sqlite3';
import {openDatabase,closeDatabase,listMedia,rawMedia,updateMetadata,undoAlbumRemoval,type LuminaDatabase} from './index.js';
import {migrateMediaPathAliases} from './media-path-migration.js';
let root:string,db:LuminaDatabase,file:string;
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-path-migrate-'));file=path.join(root,'library.db');db=openDatabase(file);});
afterEach(async()=>{if(db.open)closeDatabase(db);await rm(root,{recursive:true,force:true,maxRetries:5});});
function add(id:string,filePath:string,identity:string|null='disk:file',metadata:Record<string,unknown>={}){db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',123,100,?)").run(id,filePath,'Photo.jpg','fp-'+id);db.prepare('INSERT INTO media_details(media_id,file_identity,metadata_json) VALUES(?,?,?)').run(id,identity,JSON.stringify(metadata));}
const aliases=['C:\\Pictures\\Photo.jpg','c:/pictures/Photo.jpg','\\\\?\\C:\\Pictures\\Photo.jpg','C:\\Pictures\\photo.jpg'];
function downgrade(){db.prepare('DELETE FROM schema_migrations').run();db.prepare('INSERT INTO schema_migrations(version) VALUES(25)').run();db.exec('DROP TABLE media_id_redirects');closeDatabase(db);}

it.runIf(process.platform==='win32')('backs up schema25 once, merges verified aliases, preserves organization and hidden state, and retains historical ids',async()=>{
 aliases.forEach((value,i)=>add(String(i),value,'disk:file',i===1?{favorite:true,rating:5,displayName:'Alias title'}:{width:640,height:480}));
 db.prepare("UPDATE media SET captured_at_ms=12345 WHERE id='1'").run();
 db.exec("INSERT INTO tags(id,name) VALUES('t1','one'),('t2','two');INSERT INTO media_tags VALUES('0','t1'),('1','t2');INSERT INTO media_tag_paths VALUES('0','t1','[\"t1\"]','user'),('1','t2','[\"t2\"]','user');INSERT INTO albums(id,name,manual_cover_media_id) VALUES('a','Album','2');INSERT INTO album_media(album_id,media_id) VALUES('a','1');INSERT INTO hidden_media(media_id) VALUES('3');INSERT INTO tag_visibility_exceptions VALUES('0','t1');INSERT INTO tasks(id,kind,status,total,processed,payload_json) VALUES('pending','export','paused',2,1,'{}'),('history','delete','completed',1,1,'{}');INSERT INTO job_items(task_id,media_id,status) VALUES('pending','0','pending'),('pending','1','completed'),('history','2','completed');CREATE TABLE lan_shares(id TEXT PRIMARY KEY,media_json TEXT);INSERT INTO lan_shares VALUES('share','[\"0\",\"1\",\"2\"]');");
 db.prepare("INSERT INTO settings(key,value_json) VALUES('media-cache:1',?)").run(JSON.stringify(['preview-'+'a'.repeat(64)+'.png']));
 downgrade();db=openDatabase(file);
 expect(listMedia(db)).toEqual([]);expect(listMedia(db,{includeHidden:true})).toHaveLength(1);expect(rawMedia(db,'0')?.metadata).toMatchObject({favorite:true,rating:5,displayName:'Alias title'});
 expect(db.prepare("SELECT tag_id AS id FROM media_tags WHERE media_id='0' ORDER BY tag_id").all()).toEqual([{id:'t1'},{id:'t2'}]);expect(db.prepare("SELECT path_json AS path FROM media_tag_paths WHERE media_id='0' ORDER BY path_json").all()).toHaveLength(2);
 expect(db.prepare('SELECT media_id AS id FROM album_media').all()).toEqual([{id:'0'}]);expect(db.prepare('SELECT manual_cover_media_id AS id FROM albums').get()).toEqual({id:'0'});expect(db.prepare('SELECT * FROM tag_visibility_exceptions').all()).toEqual([]);
 expect(rawMedia(db,'0')?.capturedAtMs).toBe(12345);
 expect(db.prepare("SELECT total,processed FROM tasks WHERE id='pending'").get()).toEqual({total:1,processed:1});expect(db.prepare("SELECT media_id AS id,status FROM job_items WHERE task_id='pending'").all()).toEqual([{id:'0',status:'completed'}]);expect(db.prepare("SELECT media_id AS id FROM job_items WHERE task_id='history'").get()).toEqual({id:'2'});
 expect(rawMedia(db,'2')?.id).toBe('0');updateMetadata(db,'2',{rating:4});expect(rawMedia(db,'0')?.metadata.rating).toBe(4);expect(db.prepare('SELECT media_json AS value FROM lan_shares').get()).toEqual({value:'["0"]'});expect(db.pragma('foreign_key_check')).toEqual([]);
 const backups=(await readdir(root)).filter(name=>name.includes('.pre-m2-'));expect(backups).toHaveLength(1);const before=new Database(path.join(root,backups[0]!),{readonly:true});try{expect(before.prepare('SELECT COUNT(*) AS n FROM media').get()).toEqual({n:4});}finally{before.close();}
 closeDatabase(db);db=openDatabase(file);expect((await readdir(root)).filter(name=>name.includes('.pre-m2-'))).toHaveLength(1);expect(listMedia(db,{includeHidden:true})).toHaveLength(1);
});
it.runIf(process.platform==='win32')('invalidates stale keeper and preview checkpoints and keeps old album undo records usable',()=>{
 add('a',aliases[0]!);add('b',aliases[1]!);
 db.exec("INSERT INTO tasks(id,kind,status,payload_json) VALUES('delete','delete','paused','{\"options\":{\"kind\":\"delete\"},\"context\":{\"keepers\":[{\"keep\":\"b\",\"removeIds\":[\"a\"]}]}}'),('preview','video-preview','paused','{\"mediaId\":\"b\",\"fingerprint\":\"fp-b\"}');INSERT INTO job_items(task_id,media_id) VALUES('delete','a');INSERT INTO albums(id,name) VALUES('album','album');INSERT INTO album_removal_undo(id,album_id,detail_json) VALUES('undo','album','{\"kind\":\"ordinary\",\"mediaIds\":[\"b\"],\"directory\":[],\"cover\":\"b\"}');");
 expect(migrateMediaPathAliases(db).removed).toBe(1);
 for(const id of ['delete','preview']){const row=db.prepare('SELECT status,payload_json AS payload FROM tasks WHERE id=?').get(id) as any;expect(row.status).toBe('cancelled');expect(JSON.parse(row.payload).info.superseded).toBe(true);}
 expect(undoAlbumRemoval(db,'undo')).toMatchObject({restored:1});expect(db.prepare('SELECT media_id AS id FROM album_media').get()).toEqual({id:'a'});expect(db.pragma('foreign_key_check')).toEqual([]);
});
it.runIf(process.platform==='win32')('preserves an unknown referencing table instead of cascading away its data',()=>{
 add('a',aliases[0]!);add('b',aliases[1]!);db.exec("CREATE TABLE extra_records(media_id TEXT REFERENCES media(id) ON DELETE CASCADE,note TEXT);INSERT INTO extra_records VALUES('b','keep me');");
 expect(migrateMediaPathAliases(db)).toEqual({groups:0,removed:0});expect(db.prepare('SELECT note FROM extra_records').get()).toEqual({note:'keep me'});expect(listMedia(db)).toHaveLength(2);
});
it.runIf(process.platform==='win32')('never joins independent copies, hard links in other paths, unknown identities or case-sensitive files',()=>{
 add('a','C:\\One\\Photo.jpg');add('b','C:\\Two\\Photo.jpg');add('c','C:\\Sensitive\\Photo.jpg','disk:first');add('d','C:\\Sensitive\\photo.jpg','disk:second');add('e','C:\\Unknown\\Photo.jpg',null);add('f','c:/unknown/Photo.jpg',null);
 expect(migrateMediaPathAliases(db)).toEqual({groups:0,removed:0});expect(listMedia(db)).toHaveLength(6);
});
it.runIf(process.platform==='win32')('leaves trash/vault groups and conflicting file versions untouched',()=>{
 add('a',aliases[0]!);add('b',aliases[1]!);db.prepare('INSERT INTO vault_items(id,source_media_id,source_path_hash,metadata) VALUES(?,?,?,?)').run('vault','b','hash','{}');
 add('c','C:\\Trash\\Photo.jpg');add('d','c:/trash/Photo.jpg');db.prepare('INSERT INTO trash_entries(media_id,original_path,stored_path,snapshot_json) VALUES(?,?,?,?)').run('d','c:/trash/Photo.jpg','C:\\TrashData\\one','{}');
 add('e','C:\\Changed\\Photo.jpg');add('f','c:/changed/Photo.jpg');db.prepare("UPDATE media SET size_bytes=456 WHERE id='f'").run();
 expect(migrateMediaPathAliases(db)).toEqual({groups:0,removed:0});expect(db.prepare('SELECT COUNT(*) AS n FROM media').get()).toEqual({n:6});expect(db.pragma('foreign_key_check')).toEqual([]);
});
it.runIf(process.platform==='win32')('keeps user tag ownership when aliases also contain inherited directory assignments',()=>{
 add('a',aliases[0]!);add('b',aliases[1]!);db.exec("INSERT INTO tags(id,name) VALUES('tag','tag');INSERT INTO media_tags VALUES('a','tag'),('b','tag');INSERT INTO media_tag_origins VALUES('b','tag','ancestor');INSERT INTO albums(id,name) VALUES('album','album');INSERT INTO directory_album_media VALUES('album','a',1),('album','b',0);");
 expect(migrateMediaPathAliases(db).removed).toBe(1);expect(db.prepare('SELECT source FROM media_tag_origins').get()).toEqual({source:'user'});expect(db.prepare('SELECT owned FROM directory_album_media').get()).toEqual({owned:0});
});
