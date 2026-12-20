import {randomBytes,createHash} from 'node:crypto';
import type {LuminaDatabase} from '@lumina/storage';
type Saved={hash:string;accountId:string;stamp:string;username:string;autoLogin:boolean;expiresAt:number};
const cookieName='lumina_remember';
const token=(cookie:string|undefined)=>/(?:^|;\s*)lumina_remember=([a-f0-9]{64})(?:;|$)/u.exec(cookie??'')?.[1];
export class LanSavedLogin{
 constructor(private db:LuminaDatabase,private scope=""){if(!scope)db.exec('CREATE TABLE IF NOT EXISTS lan_saved_logins(token_hash TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,stamp TEXT NOT NULL,username TEXT NOT NULL,auto_login INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL)');}
 private hash(cookie:string|undefined){const value=token(cookie);return value?createHash('sha256').update(this.scope+value).digest('hex'):undefined;}
 read(cookie:string|undefined){const hash=this.hash(cookie);if(!hash)return undefined;const row=this.db.prepare('SELECT token_hash AS hash,account_id AS accountId,stamp,username,auto_login AS autoLogin,expires_at AS expiresAt FROM lan_saved_logins WHERE token_hash=?').get(hash) as Saved|undefined;if(row&&row.expiresAt<=Date.now()){this.db.prepare('DELETE FROM lan_saved_logins WHERE token_hash=?').run(hash);return undefined;}return row?{...row,autoLogin:Boolean(row.autoLogin)}:undefined;}
 save(cookie:string|undefined,accountId:string,stamp:string,username:string,autoLogin:boolean){
  this.forget(cookie);this.db.prepare('DELETE FROM lan_saved_logins WHERE expires_at<=?').run(Date.now());
  const value=randomBytes(32).toString('hex'),hash=createHash('sha256').update(this.scope+value).digest('hex'),expiresAt=Date.now()+30*86400000;
  this.db.prepare('INSERT INTO lan_saved_logins VALUES(?,?,?,?,?,?)').run(hash,accountId,stamp,username,autoLogin?1:0,expiresAt);
  this.db.prepare('DELETE FROM lan_saved_logins WHERE token_hash IN(SELECT token_hash FROM lan_saved_logins ORDER BY expires_at DESC LIMIT -1 OFFSET 64)').run();
  return `${cookieName}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=2592000`;
 }
 disableAuto(cookie:string|undefined){const hash=this.hash(cookie);if(hash)this.db.prepare('UPDATE lan_saved_logins SET auto_login=0 WHERE token_hash=?').run(hash);}
 forget(cookie:string|undefined){const hash=this.hash(cookie);if(hash)this.db.prepare('DELETE FROM lan_saved_logins WHERE token_hash=?').run(hash);return `${cookieName}=; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=0`;}
}
