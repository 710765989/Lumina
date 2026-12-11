import {randomUUID,createHash} from 'node:crypto';
import {open,unlink} from 'node:fs/promises';
import path from 'node:path';
import type {M3SecurityCommand} from '@lumina/contracts';
import {type LuminaDatabase,refreshMediaStats} from '@lumina/storage';
import {LocalSecurity,passwordHash} from './local-security.js';
import {secretHash,verifySecret,recoveryCode,normalizeCode,type DeriveKey,type KdfRecord} from './secure-kdf.js';
import {absoluteDirectory,newArchive,durableJson,digestFile} from './data-archive.js';
const rootActor={id:'root',username:'root',displayName:'root'};
export class SecurityRecovery{
 private pending?:{hash:KdfRecord;at:number;actorId:string;actorVersion:number};
 constructor(private db:LuminaDatabase,private security:LocalSecurity,private idle:()=>boolean,private derive?:DeriveKey){}
 private saved(){const row=this.db.prepare("SELECT value_json FROM settings WHERE key='security-recovery'").get() as {value_json:string}|undefined;return row?JSON.parse(row.value_json) as KdfRecord:null;}
 status(){return {configured:Boolean(this.saved())};}
 private async authorize(code:string){
  const limit=this.db.prepare("SELECT failures,locked_until AS until FROM security_login_limits WHERE key='root-recovery'").get() as {failures:number;until:number}|undefined;
  if(limit&&limit.until>Date.now())throw new Error('救援码尝试过多，请在5分钟后重试');
  const record=this.saved();if(!record)throw new Error('尚未设置救援恢复码，请先由管理员设置');
  if(!await verifySecret(normalizeCode(code),record,this.derive)){
   const failures=(limit?.until&&limit.until<=Date.now()?0:limit?.failures??0)+1;
   this.db.prepare("INSERT OR REPLACE INTO security_login_limits VALUES('root-recovery',?,?)").run(failures,failures>=5?Date.now()+300000:0);this.security.audit(rootActor,'recovery.verify','denied',{});throw new Error('救援恢复码不正确');
  }
  this.db.prepare("DELETE FROM security_login_limits WHERE key='root-recovery'").run();
 }
 async verify(code:string){return this.security.exclusive(()=>this.authorize(code));}
 async handle(command:Extract<M3SecurityCommand,{type:`recovery.${string}`}>) {
  if(command.type==='recovery.status')return this.status();
  return this.security.exclusive(async()=>{
   if(command.type==='recovery.prepare'){
    const actor=await this.security.reauthenticateAdmin(command.password);const old=this.saved();if(old){if(!command.oldRecoveryCode)throw new Error('轮换救援码需要当前救援码');await this.authorize(command.oldRecoveryCode);}
    const code=recoveryCode(),hash=await secretHash(normalizeCode(code),this.derive);this.security.assertCurrent(actor);this.pending={hash,at:Date.now(),actorId:actor.id,actorVersion:actor.authVersion};return {recoveryCode:code};
   }
   if(command.type==='recovery.confirm'){
    const actor=this.security.requireAdmin(),pending=this.pending;if(!pending||pending.actorId!==actor.id||pending.actorVersion!==actor.authVersion||Date.now()-pending.at>600000)throw new Error('保存确认已过期，请重新生成救援码');
    if(!await verifySecret(normalizeCode(command.recoveryCode),pending.hash,this.derive))throw new Error('请正确输入刚才显示的救援码');this.security.assertCurrent(actor);
    this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('security-recovery',?)").run(JSON.stringify(pending.hash));this.pending=undefined;this.security.audit(actor,'recovery.configure','success',{});return {ok:true};
   }
   await this.authorize(command.recoveryCode);
   if(command.type==='recovery.accounts'){this.security.audit(rootActor,command.type,'success',{});return {items:this.db.prepare('SELECT id,username,display_name AS displayName,role,enabled FROM accounts ORDER BY created_at,id').all()};}
   if(command.type==='recovery.audit'){
    const where="WHERE (?='' OR instr(actor_name,?)>0 OR instr(action,?)>0 OR instr(detail_json,?)>0) AND (?='' OR result=?)",args=[command.query,command.query,command.query,command.query,command.result,command.result];
    return {total:(this.db.prepare(`SELECT COUNT(*) AS n FROM security_audit ${where}`).get(...args) as {n:number}).n,items:this.db.prepare(`SELECT * FROM security_audit ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args,command.limit,command.offset)};
   }
   if(command.type==='recovery.auditItems')return {total:(this.db.prepare('SELECT COUNT(*) AS n FROM security_audit_items WHERE audit_id=?').get(command.id) as {n:number}).n,items:(this.db.prepare('SELECT file_json FROM security_audit_items WHERE audit_id=? ORDER BY ordinal LIMIT ? OFFSET ?').all(command.id,command.limit,command.offset) as {file_json:string}[]).map(row=>JSON.parse(row.file_json))};
   if(!this.idle())throw new Error('请先暂停或完成当前任务，再执行救援操作');
   if(command.type==='recovery.resetPassword'){
    const row=this.db.prepare('SELECT username FROM accounts WHERE id=?').get(command.id) as {username:string}|undefined;if(!row)throw new Error('账号不存在');const hash=await passwordHash(command.password);
    this.db.transaction(()=>{if(!this.db.prepare('UPDATE accounts SET password_hash=?,auth_version=auth_version+1 WHERE id=?').run(hash,command.id).changes)throw new Error('账号不存在');this.db.prepare('DELETE FROM security_login_limits WHERE key=?').run(createHash('sha256').update(JSON.stringify(row.username.normalize('NFKC').toLocaleLowerCase())).digest('hex'));this.security.audit(rootActor,command.type,'success',{id:command.id});})();this.security.invalidateSessions();return {ok:true};
   }
   if(command.type==='recovery.setAccount'){
    const row=this.db.prepare('SELECT role,enabled FROM accounts WHERE id=?').get(command.id) as {role:string;enabled:number}|undefined;if(!row)throw new Error('账号不存在');
    if(row.role==='admin'&&row.enabled&&(!command.enabled||command.role!=='admin')&&(this.db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE role='admin' AND enabled=1").get() as {n:number}).n<=1)throw new Error('至少保留一个启用的管理员');
    this.db.transaction(()=>{this.db.prepare('UPDATE accounts SET role=?,enabled=?,auth_version=auth_version+1,policy_version=policy_version+1 WHERE id=?').run(command.role,Number(command.enabled),command.id);this.security.audit(rootActor,command.type,'success',{id:command.id,role:command.role,enabled:command.enabled});})();this.security.invalidateSessions();return {ok:true};
   }
   if(command.type==='recovery.checkIndex'){
    const result=this.db.pragma('quick_check',{simple:true});if(result!=='ok')throw new Error('数据库完整性检查未通过，请保留原数据库并从备份恢复');
    if(command.repair){this.db.transaction(()=>{this.db.exec('DELETE FROM media_fts;INSERT INTO media_fts(media_id,searchable) SELECT id,absolute_path FROM media');refreshMediaStats(this.db);})();}
    this.security.audit(rootActor,command.type,'success',{repair:command.repair});return {ok:true,media:(this.db.prepare('SELECT COUNT(*) AS n FROM media').get() as {n:number}).n};
   }
   if(command.type==='recovery.exportMetadata')return this.exportMetadata(command.directory);
   throw new Error('无效的救援操作');
  });
 }
 private async exportMetadata(directory:string){
  const target=await newArchive(absoluteDirectory(directory),'Lumina-metadata-'+new Date().toISOString().slice(0,10)),file=path.join(target,'metadata.jsonl'),output=await open(file,'wx',0o600);
  try{for(const table of ['media','media_details','tags','tag_edges','media_tags','media_tag_origins','albums','album_media','album_tags','smart_albums','directory_rules'])for(const row of this.db.prepare(`SELECT * FROM ${table}`).iterate())await output.write(JSON.stringify({table,row})+'\n');await output.sync();}finally{await output.close();}
  await durableJson(path.join(target,'manifest.json'),{format:'lumina-metadata',version:1,includesOriginals:false,includesVault:false,sha256:await digestFile(file)});this.security.audit(rootActor,'recovery.exportMetadata','success',{});return {directory:target};
 }
}
export async function exportAudit(db:LuminaDatabase,security:LocalSecurity,recovery:SecurityRecovery,command:Extract<M3SecurityCommand,{type:'audit.export'}>){
 let actor:ReturnType<LocalSecurity['requireAdmin']>|typeof rootActor;
 if(command.recoveryCode){await recovery.verify(command.recoveryCode);actor=rootActor;}else actor=security.requireAdmin();
 if(command.from&&command.to&&command.from>command.to)throw new Error('开始时间不能晚于结束时间');
 const target=await newArchive(absoluteDirectory(command.directory),'Lumina-audit-'+new Date().toISOString().slice(0,10)),file=path.join(target,'audit.jsonl'),output=await open(file,'wx',0o600),upper=(db.prepare('SELECT COALESCE(MAX(id),0) AS n FROM security_audit').get() as {n:number}).n;
 let count=0,fileCount=0;
 try{
  const rows=db.prepare(`SELECT * FROM security_audit WHERE id<=? AND (?='' OR instr(actor_name,?)>0 OR instr(action,?)>0 OR instr(detail_json,?)>0) AND (?='' OR result=?) AND (? IS NULL OR created_at>=?) AND (? IS NULL OR created_at<=?) ORDER BY id`).iterate(upper,command.query,command.query,command.query,command.query,command.result,command.result,command.from??null,command.from??null,command.to??null,command.to??null);
  for(const row of rows as Iterable<any>){if(actor.id!=='root')security.assertCurrent(actor as any);const {id,hash,...record}=row;if(createHash('sha256').update(JSON.stringify(record)).digest('hex')!==hash)throw new Error('审计记录校验失败，未生成有效档案');const files=(db.prepare('SELECT ordinal,file_json FROM security_audit_items WHERE audit_id=? ORDER BY ordinal').all(id) as {ordinal:number;file_json:string}[]);const decoded=files.map(item=>JSON.parse(item.file_json));if(createHash('sha256').update(JSON.stringify(decoded)).digest('hex')!==JSON.parse(row.detail_json).filesHash)throw new Error('审计明细校验失败，未生成有效档案');await output.write(JSON.stringify({kind:'audit',record:row})+'\n');for(const item of files){await output.write(JSON.stringify({kind:'file',auditId:id,ordinal:item.ordinal,record:JSON.parse(item.file_json)})+'\n');fileCount++;}count++;}
  await output.sync();
 }catch(error){await output.close();await unlink(file).catch(()=>{});throw error;}
 await output.close();await durableJson(path.join(target,'manifest.json'),{format:'lumina-audit',version:1,createdAt:new Date().toISOString(),id:randomUUID(),count,fileCount,upperId:upper,filters:{query:command.query,result:command.result,from:command.from,to:command.to},sha256:await digestFile(file),filteredChain:true});security.audit(actor,'audit.export','success',{count,fileCount});return {directory:target,count,fileCount};
}
