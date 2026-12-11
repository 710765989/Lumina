import type {LuminaDatabase} from './index.js';
export function initializeSecurity(db:LuminaDatabase){
 db.function('lumina_security_actor',()=>null);
 db.exec(`CREATE TABLE IF NOT EXISTS accounts(
  id TEXT PRIMARY KEY,username TEXT NOT NULL COLLATE NOCASE UNIQUE,role TEXT NOT NULL CHECK(role IN('admin','member')),
  password_hash TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,permissions_json TEXT NOT NULL,
  auth_version INTEGER NOT NULL DEFAULT 1,policy_version INTEGER NOT NULL DEFAULT 1,
  phone TEXT,email TEXT,external_id TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,display_name TEXT NOT NULL DEFAULT ''
 );
 CREATE TABLE IF NOT EXISTS account_album_acl(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,can_view INTEGER NOT NULL DEFAULT 1,can_export INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(account_id,album_id));
 CREATE TABLE IF NOT EXISTS security_login_limits(key TEXT PRIMARY KEY,failures INTEGER NOT NULL,locked_until INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS task_actors(task_id TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,account_id TEXT,permission TEXT NOT NULL DEFAULT '');
 CREATE TRIGGER IF NOT EXISTS task_actor_insert AFTER INSERT ON tasks WHEN lumina_security_actor() IS NOT NULL BEGIN INSERT INTO task_actors(task_id,account_id) VALUES(NEW.id,lumina_security_actor());END;
 CREATE TABLE IF NOT EXISTS security_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_id TEXT,actor_name TEXT NOT NULL,action TEXT NOT NULL,result TEXT NOT NULL,detail_json TEXT NOT NULL,created_at TEXT NOT NULL,previous_hash TEXT NOT NULL,hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS security_audit_items(audit_id INTEGER NOT NULL REFERENCES security_audit(id),ordinal INTEGER NOT NULL,file_json TEXT NOT NULL,PRIMARY KEY(audit_id,ordinal));
 CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON security_audit BEGIN SELECT RAISE(ABORT,'审计记录不能修改');END;
 CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON security_audit BEGIN SELECT RAISE(ABORT,'审计记录不能删除');END;
 CREATE TRIGGER IF NOT EXISTS audit_items_no_update BEFORE UPDATE ON security_audit_items BEGIN SELECT RAISE(ABORT,'审计明细不能修改');END;
 CREATE TRIGGER IF NOT EXISTS audit_items_no_delete BEFORE DELETE ON security_audit_items BEGIN SELECT RAISE(ABORT,'审计明细不能删除');END;
 CREATE INDEX IF NOT EXISTS idx_task_actors_account ON task_actors(account_id,task_id);
 CREATE INDEX IF NOT EXISTS idx_audit_created ON security_audit(created_at DESC,id DESC);`);
 if(!(db.prepare('PRAGMA table_info(accounts)').all() as {name:string}[]).some(column=>column.name==='display_name'))db.exec("ALTER TABLE accounts ADD COLUMN display_name TEXT NOT NULL DEFAULT ''");
}
