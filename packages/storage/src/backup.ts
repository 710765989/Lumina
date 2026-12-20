import {initializeAlbumPrivacy} from './album-privacy.js';
import Database from 'better-sqlite3';
import type {LuminaDatabase} from './index.js';
import {initializeM3Security} from './m3-security.js';
import {initializeSecurity} from './security.js';
import {registerMediaFunctions} from './sqlite-media-functions.js';

function connect(file:string,options?:Database.Options){const db=new Database(file,options);registerMediaFunctions(db);return db;}

// Inspection never migrates or executes triggers from an imported database.
export function inspectDatabase(file:string,maxSchema:number){
 const db=connect(file,{readonly:true,fileMustExist:true});
 try{
  if(db.pragma('quick_check',{simple:true})!=='ok')throw new Error('备份数据库损坏');
  const schema=Number((db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as {version:number}).version);
  if(!Number.isInteger(schema)||schema<12||schema>maxSchema)throw new Error('备份版本不受支持，请使用匹配的程序版本');
  if((db.pragma('foreign_key_check') as unknown[]).length)throw new Error('备份数据关系不完整');
  const count=(table:string)=>Number((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {n:number}).n);
  return {schema,media:count('media'),albums:count('albums'),tags:count('tags'),tasks:count('tasks')};
 }finally{db.close();}
}

export function sanitizeRestoredDatabase(file:string){
 const db=connect(file);
 try{
  db.transaction(()=>{
   // A restore must not restart old deletions, expiry, scans or attribute jobs.
   db.prepare("UPDATE tasks SET status='paused' WHERE status IN('running','queued')").run();
   const row=db.prepare("SELECT value_json AS value FROM settings WHERE key='organization'").get() as {value:string}|undefined;
   db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('organization',?)").run(JSON.stringify({...row?JSON.parse(row.value):{},watch:false,syncHidden:false}));
   db.exec("DELETE FROM windows_visibility_queue;DELETE FROM cache_inventory;DELETE FROM settings WHERE key IN('task-history-policy','task-history-archives','backup-last','restore-pending','public-access-preferences','public-access-proxy-hash')");
   db.exec('UPDATE trash_entries SET expires_at=NULL');
  })();
  db.pragma('wal_checkpoint(TRUNCATE)');
 }finally{db.close();}
}

export async function snapshotDatabase(db:LuminaDatabase,file:string){
 await db.backup(file);
 // A standalone snapshot must not depend on WAL/SHM companions, including when
 // it is later inspected on a read-only drive.
 checkpointDatabase(file);
}

export function checkpointDatabase(file:string){const db=connect(file);try{db.pragma('wal_checkpoint(TRUNCATE)');db.pragma('journal_mode=DELETE');}finally{db.close();}}
export function readOnlyDatabase(file:string):LuminaDatabase{return connect(file,{readonly:true,fileMustExist:true});}
export function preserveSecurityState(file:string,current:string){
 const db=connect(file),source=connect(current,{readonly:true,fileMustExist:true});
 try{
  const exists=Boolean(source.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='accounts'").get());
  if(!exists)return;
  const albums=new Set((db.prepare('SELECT id FROM albums').all() as {id:string}[]).map(row=>row.id));
  for(const row of source.prepare('SELECT album_id FROM account_album_acl WHERE can_view=0 OR can_export=0').all() as {album_id:string}[])if(!albums.has(row.album_id))throw new Error('备份缺少当前受限相册，请先核对账号的相册权限后再恢复');
  initializeSecurity(db);initializeM3Security(db);initializeAlbumPrivacy(db);const hasVault=Boolean(source.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='vault_items'").get());const displayNameColumn=(source.prepare('PRAGMA table_info(accounts)').all() as {name:string}[]).some(column=>column.name==='display_name')?'display_name':'username';db.prepare('ATTACH DATABASE ? AS current_security').run(current);
  db.transaction(()=>{
   db.exec(`DROP TRIGGER audit_no_delete;DROP TRIGGER audit_items_no_delete;
    DELETE FROM account_album_acl;DELETE FROM task_actors;DELETE FROM accounts;DELETE FROM security_login_limits;DELETE FROM security_audit_items;DELETE FROM security_audit;
    DELETE FROM settings WHERE key LIKE 'security-%';
    INSERT INTO settings SELECT * FROM current_security.settings WHERE key LIKE 'security-%';
    INSERT INTO accounts(id,username,role,password_hash,enabled,permissions_json,auth_version,policy_version,phone,email,external_id,created_at,display_name) SELECT id,username,role,password_hash,enabled,permissions_json,auth_version,policy_version,phone,email,external_id,created_at,${displayNameColumn} FROM current_security.accounts;
    UPDATE accounts SET auth_version=auth_version+1;
    INSERT INTO account_album_acl SELECT a.* FROM current_security.account_album_acl a JOIN albums b ON b.id=a.album_id;
    INSERT INTO security_login_limits SELECT * FROM current_security.security_login_limits;
    INSERT INTO security_audit SELECT * FROM current_security.security_audit;
    INSERT INTO security_audit_items SELECT * FROM current_security.security_audit_items;
    INSERT INTO task_actors SELECT a.* FROM current_security.task_actors a JOIN tasks t ON t.id=a.task_id;`);
   if(hasVault)db.exec(`DELETE FROM vault_items;DELETE FROM vault_jobs;
    INSERT INTO vault_items SELECT * FROM current_security.vault_items;INSERT INTO vault_jobs SELECT * FROM current_security.vault_jobs;
    UPDATE vault_jobs SET state='paused' WHERE state IN('running','queued');
    DELETE FROM media_fts WHERE media_id IN(SELECT source_media_id FROM vault_items);
    DELETE FROM media WHERE id IN(SELECT source_media_id FROM vault_items);
    INSERT OR IGNORE INTO tasks(id,kind,status,processed,total,payload_json) SELECT id,kind,status,processed,total,payload_json FROM current_security.tasks WHERE kind='vault';
    UPDATE tasks SET status='paused' WHERE kind='vault' AND status IN('running','queued');`);
   if(source.prepare("SELECT 1 FROM sqlite_master WHERE name='vault_album_groups' AND type='table'").get()){
    db.exec(`DELETE FROM vault_album_groups;INSERT INTO vault_album_groups SELECT * FROM current_security.vault_album_groups;
     INSERT OR IGNORE INTO albums SELECT a.* FROM current_security.albums a WHERE a.id IN(WITH RECURSIVE required(id) AS(SELECT album_id FROM current_security.album_privacy UNION SELECT a.parent_id FROM current_security.albums a JOIN required r ON r.id=a.id WHERE a.parent_id IS NOT NULL) SELECT id FROM required);
     DELETE FROM album_privacy;INSERT INTO album_privacy SELECT * FROM current_security.album_privacy;
     UPDATE albums SET name='保险库相册',description='',manual_cover_media_id=NULL,cover_mode='auto' WHERE id IN(SELECT album_id FROM album_privacy WHERE vault_group_id IS NOT NULL);
     DELETE FROM smart_albums WHERE album_id IN(SELECT album_id FROM album_privacy WHERE vault_group_id IS NOT NULL);
     DELETE FROM album_tags WHERE album_id IN(SELECT album_id FROM album_privacy WHERE vault_group_id IS NOT NULL);`);
   }
   if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='album_tag_paths'").get())db.exec('DELETE FROM album_tag_paths WHERE album_id IN(SELECT album_id FROM album_privacy WHERE vault_group_id IS NOT NULL)');
  })();initializeSecurity(db);db.exec('DETACH DATABASE current_security');
 }finally{source.close();db.close();}
}
export function historyIndexDatabase(file:string):LuminaDatabase{
 const db=new Database(file);
 db.exec('CREATE TABLE tasks(id TEXT PRIMARY KEY,kind TEXT,status TEXT,at TEXT,search TEXT,record TEXT);CREATE TABLE items(task_id TEXT,ordinal INTEGER,record TEXT,PRIMARY KEY(task_id,ordinal));CREATE INDEX items_task ON items(task_id);CREATE INDEX tasks_at ON tasks(at DESC)');
 return db;
}
