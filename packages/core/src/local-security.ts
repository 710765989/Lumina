import {accountAlbumPolicy,saveAccountAlbumPolicy} from '@lumina/storage';
import {AsyncLocalStorage} from 'node:async_hooks';
import {scrypt,randomBytes,randomUUID,timingSafeEqual,createHash} from 'node:crypto';
import {rolePresets,capabilitySchema,type Capabilities,type PublicAccount,type SecurityCommand,type SecurityStatus} from '@lumina/contracts';
import type {LuminaDatabase} from '@lumina/storage';
import {PermissionProfiles} from './permission-profiles.js';
type Account={id:string;username:string;display_name:string;role:'admin'|'member';enabled:number;password_hash:string;permissions_json:string;auth_version:number;policy_version:number};
export type Principal=PublicAccount&{authVersion:number};
const derive=(password:string,salt:Buffer)=>new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024},(error,value)=>error?reject(error):resolve(value)));
export async function passwordHash(password:string){const salt=randomBytes(16);return `scrypt-v1$${salt.toString('hex')}$${(await derive(password,salt)).toString('hex')}`;}
export async function verifyPassword(password:string,encoded:string){const [version,salt,digest]=encoded.split('$');const valid=version==='scrypt-v1'&&/^[a-f0-9]{32}$/u.test(salt??'')&&/^[a-f0-9]{128}$/u.test(digest??'');const computed=await derive(password,Buffer.from(valid?salt!:'0'.repeat(32),'hex'));return valid&&timingSafeEqual(computed,Buffer.from(digest!,'hex'));}
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const publicAccount=(row:Account):PublicAccount=>({id:row.id,username:row.username,displayName:row.display_name?.trim()||row.username,role:row.role,enabled:Boolean(row.enabled),permissions:row.role==='admin'?{...rolePresets.parent,manageHiddenTags:true,manageHiddenMedia:true,manageHiddenDirectories:true}:capabilitySchema.parse(JSON.parse(row.permissions_json)),version:row.policy_version});
function redact(value:any):any{if(Array.isArray(value))return value.slice(0,100000).map(redact);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!/password|secret|token|preferences|recovery/iu.test(key)).map(([key,val])=>[key,redact(val)]));return typeof value==='string'&&value.length>4096?value.slice(0,4096):value;}
export class LocalSecurity{
 private session?:{id:string;authVersion:number;expiresAt:number};private authBusy=false;private modeVersion=0;
 private remoteContext=new AsyncLocalStorage<{id:string;stamp:string}>();
 private context=new AsyncLocalStorage<Principal>();private profiles:PermissionProfiles;
 constructor(private db:LuminaDatabase,private notify:()=>void,private idle:()=>boolean,private onChange:()=>void){this.profiles=new PermissionProfiles(db);if(!this.primaryAdminId()){const row=db.prepare("SELECT a.id FROM accounts a LEFT JOIN security_audit s ON s.actor_id=a.id AND s.action='security.setup' AND s.result='success' WHERE a.role='admin' ORDER BY s.id IS NULL,s.id,a.rowid LIMIT 1").get() as {id:string}|undefined;if(row)this.setPrimaryAdmin(row.id);}db.function('lumina_security_actor',()=>this.context.getStore()?.id==='local'?null:this.context.getStore()?.id??null);}
 configured(){return Boolean(this.db.prepare('SELECT 1 FROM accounts LIMIT 1').get());}
 enabled(){return this.configured()&&(this.db.prepare("SELECT value_json FROM settings WHERE key='security-login-enabled'").get() as {value_json:string}|undefined)?.value_json!=='false';}
 private setEnabled(value:boolean){this.modeVersion++;this.db.prepare("INSERT INTO settings(key,value_json) VALUES('security-login-enabled',?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json").run(JSON.stringify(value));}
 private assertIdle(){if(!this.idle())throw new Error('请先等待当前任务结束，再切换账号登录');}
 private async authenticate(username:string,password:string,action:string,expected?:{accountId?:string;authVersion?:number}){
  username=username.normalize('NFKC').toLocaleLowerCase();const key=digest(username),limit=this.db.prepare('SELECT failures,locked_until AS until FROM security_login_limits WHERE key=?').get(key) as {failures:number;until:number}|undefined;
  if(limit&&limit.until>Date.now())throw new Error('登录尝试过多，请在5分钟后重试');
  const row=this.db.prepare('SELECT * FROM accounts WHERE username=? COLLATE NOCASE').get(username) as Account|undefined;
  if(!await verifyPassword(password,row?.password_hash??'')||!row?.enabled||expected?.accountId!==undefined&&(row.id!==expected.accountId||row.auth_version!==expected.authVersion)){const failures=(limit&&limit.until<=Date.now()&&limit.until>0?0:limit?.failures??0)+1;this.db.prepare('INSERT OR REPLACE INTO security_login_limits VALUES(?,?,?)').run(key,failures,failures>=5?Date.now()+5*60000:0);this.audit(null,action,'denied',{username});throw new Error('账号或密码错误，或账号已停用');}
  this.db.prepare('DELETE FROM security_login_limits WHERE key=?').run(key);return row;
 }
 async authenticateLan(username:string,password:string){
  return this.exclusive(async()=>{
   if(!this.enabled())throw new Error('账号登录已关闭');
   const version=this.modeVersion,row=await this.authenticate(username,password,'security.lanLogin'),current=this.row(row.id);
   if(!this.enabled()||version!==this.modeVersion||!current?.enabled||current.auth_version!==row.auth_version||current.policy_version!==row.policy_version)throw new Error('账号或密码错误，或账号已停用');
   this.audit(publicAccount(current),'security.lanLogin','success',{});return publicAccount(current);
  });
 }
 private primaryAdminId(){const row=this.db.prepare("SELECT value_json FROM settings WHERE key='security-primary-admin-id'").get() as {value_json:string}|undefined;return row?JSON.parse(row.value_json) as string:undefined;}
 private setPrimaryAdmin(id:string){this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('security-primary-admin-id',?)").run(JSON.stringify(id));}
 private present(row:Account):PublicAccount{return {...publicAccount(row),primaryAdmin:row.id===this.primaryAdminId()};}
 private row(id:string){return this.db.prepare('SELECT * FROM accounts WHERE id=?').get(id) as Account|undefined;}
 status():SecurityStatus{
  if(!this.enabled())return {enabled:false,configured:this.configured(),user:{id:'local',username:'本机管理员',displayName:'本机管理员',role:'admin',enabled:true,permissions:{...rolePresets.parent,manageHiddenTags:true,manageHiddenMedia:true,manageHiddenDirectories:true},version:this.modeVersion},expiresAt:null};
  const row=this.session?this.row(this.session.id):undefined;
  if(!row||!row.enabled||row.auth_version!==this.session?.authVersion||Date.now()>=this.session.expiresAt){const expired=Boolean(this.session);this.session=undefined;if(expired)this.onChange();return {enabled:true,configured:true,user:null,expiresAt:null};}
  return {enabled:true,configured:true,user:this.present(row),expiresAt:this.session.expiresAt};
 }
 isLanRequest(){return Boolean(this.remoteContext.getStore());}
 async withLanAccount<T>(id:string,stamp:string,action:()=>Promise<T>):Promise<T>{return this.remoteContext.run({id,stamp},async()=>{this.principal();return action();});}
 principal():Principal{const remote=this.remoteContext.getStore();if(remote){if(remote.id==='local'&&!this.enabled()&&remote.stamp==='local')return {...this.status().user!,authVersion:0};const row=this.row(remote.id);if(!this.enabled()||!row?.enabled||`${row.auth_version}:${row.policy_version}`!==remote.stamp)throw new Error('账号或权限已变化，请重新操作');return {...this.present(row),authVersion:row.auth_version};}const status=this.status();if(!status.user)throw new Error('请先登录本地账号');return {...status.user,authVersion:this.session?.authVersion??0};}
 assertCurrent(principal:Principal){const current=this.principal();if(current.id!==principal.id||current.authVersion!==principal.authVersion||current.version!==principal.version)throw new Error('账号或权限已变化，请重新操作');}
 requireAdmin(){const actor=this.principal();if(actor.role!=='admin')throw new Error('此操作仅管理员可用');return actor;}
 requirePermission(key:keyof Capabilities){const actor=this.principal();this.requireCapability(actor,key);return actor;}
 requireCapability(actor:Principal,key:keyof Capabilities){if(actor.role!=='admin'&&!actor.permissions[key])throw new Error('当前账号没有此操作权限');}
 invalidateSessions(){this.session=undefined;this.change();}
 async withRecoveryAdmin<T>(username:string,password:string,action:(actor:Principal,check:()=>void)=>Promise<T>){
  return this.exclusive(async()=>{if(!this.enabled())throw new Error('请先启用账号登录');const mode=this.modeVersion,row=await this.authenticate(username,password,'security.recoveryLogin');if(row.role!=='admin'||!row.enabled)throw new Error('此操作仅管理员可用');const actor={...this.present(row),authVersion:row.auth_version};
   const check=()=>{const current=this.row(row.id);if(!this.enabled()||mode!==this.modeVersion||!current?.enabled||current.role!=='admin'||current.auth_version!==row.auth_version||current.policy_version!==row.policy_version)throw new Error('账号或权限已变化，请重新操作');};check();return action(actor,check);
  });
 }
 async reauthenticateAdmin(password:string){const actor=this.requireAdmin();if(actor.id==='local'||!this.enabled())throw new Error('请先启用并登录管理员账号');const row=await this.authenticate(actor.username,password,'security.reauthenticate');this.assertCurrent(actor);if(row.role!=='admin')throw new Error('此操作仅管理员可用');return actor;}
 async exclusive<T>(action:()=>Promise<T>){if(this.authBusy)throw new Error('账号操作正在处理中，请稍候');this.authBusy=true;try{return await action();}finally{this.authBusy=false;}}
 private change(){this.onChange();}
 async handle(command:SecurityCommand):Promise<unknown>{
  if(command.type==='security.status')return this.status();
  if(command.type==='security.login')return this.exclusive(async()=>{
   if(!this.enabled())throw new Error('账号登录已关闭，请先重新启用');
   const row=await this.authenticate(command.username,command.password,command.type,{accountId:command.expectedAccountId,authVersion:command.expectedAuthVersion});if(!this.enabled())throw new Error('账号登录已关闭，请先重新启用');
   this.session={id:row.id,authVersion:row.auth_version,expiresAt:Date.now()+8*3600000};this.audit(publicAccount(row),'security.login','success',{});this.change();return this.status();
  });
  if(command.type==='security.enable')return this.exclusive(async()=>{
   if(this.enabled())throw new Error('本地账号安全已经启用');if(!this.configured())throw new Error('请先创建管理员账号');this.assertIdle();
   const row=await this.authenticate(command.username,command.password,command.type);if(row.role!=='admin')throw new Error('此操作仅管理员可用');this.assertIdle();
   this.db.transaction(()=>{this.setEnabled(true);this.db.prepare('UPDATE accounts SET auth_version=auth_version+1').run();this.audit(publicAccount(row),command.type,'success',{});})();
   this.session={id:row.id,authVersion:row.auth_version+1,expiresAt:Date.now()+8*3600000};this.change();return this.status();
  });
  if(command.type==='security.disable')return this.exclusive(async()=>{
   if(!this.enabled())throw new Error('账号登录已经关闭');const actor=this.requireAdmin();this.assertIdle();const row=await this.authenticate(actor.username,command.password,command.type);this.assertCurrent(actor);this.assertIdle();
   this.db.transaction(()=>{this.audit(publicAccount(row),command.type,'success',{});this.setEnabled(false);this.db.prepare('UPDATE accounts SET auth_version=auth_version+1').run();})();this.session=undefined;this.change();return this.status();
  });
  if(command.type==='security.setup')return this.exclusive(async()=>{
   if(this.configured())throw new Error('已有账号，请验证管理员身份重新启用');if(!this.idle())throw new Error('请先等待当前任务结束，再启用账号安全');
   const hash=await passwordHash(command.password);if(this.configured())throw new Error('已有账号，请验证管理员身份重新启用');if(!this.idle())throw new Error('请先等待当前任务结束，再启用账号安全');const id=randomUUID();
   this.db.prepare('INSERT INTO accounts(id,username,role,password_hash,permissions_json,display_name) VALUES(?,?,?,?,?,?)').run(id,command.username.normalize('NFKC').toLocaleLowerCase(),'admin',hash,JSON.stringify(rolePresets.parent),command.displayName??command.username);this.setPrimaryAdmin(id);this.setEnabled(true);this.session={id,authVersion:1,expiresAt:Date.now()+8*3600000};this.audit(this.principal(),'security.setup','success',{username:command.username});this.change();return this.status();
  });
  if(!this.enabled())throw new Error('账号登录已关闭，请先重新启用');
  const actor=this.principal();
  if(command.type==='security.sessionStamp')return {accountId:actor.id,authVersion:actor.authVersion};
  if(command.type==='security.logout'){this.audit(actor,'security.logout','success',{});this.session=undefined;this.change();return this.status();}
  if(command.type==='security.changePassword')return this.exclusive(async()=>{const row=this.row(actor.id);if(!row||!await verifyPassword(command.oldPassword,row.password_hash))throw new Error('当前密码不正确');const hash=await passwordHash(command.password);this.assertCurrent(actor);this.db.prepare('UPDATE accounts SET password_hash=?,auth_version=auth_version+1 WHERE id=?').run(hash,actor.id);this.audit(actor,command.type,'success',{});this.session=undefined;this.change();return {ok:true};});
  if(command.type==='security.delete'){
   if(actor.role!=='admin'&&command.id!==actor.id)throw new Error('只能删除自己的账号');
   const row=this.row(command.id);if(!row)throw new Error('账号不存在');
   if(row.id===actor.id&&row.id===this.primaryAdminId())throw new Error('主管理员不能删除当前登录账号，请使用关闭账号登录');
   if(row.role==='admin'&&row.enabled&&(this.db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE role='admin' AND enabled=1").get() as {n:number}).n<=1)throw new Error('至少保留一个启用的管理员');
   this.db.transaction(()=>{this.db.prepare('DELETE FROM accounts WHERE id=?').run(row.id);this.db.prepare('DELETE FROM settings WHERE key=?').run('security-album-access:'+row.id);this.profiles.bind(row.id,null);if(row.id===this.primaryAdminId())this.setPrimaryAdmin(actor.id);this.audit(actor,command.type,'success',{id:row.id,username:row.username,self:row.id===actor.id});})();
   if(row.id===actor.id)this.session=undefined;this.change();return {ok:true};
  }
  this.requireAdmin();
  switch(command.type){
   case 'security.profiles':return {items:this.profiles.list()};
   case 'security.saveProfile':{const profile=this.profiles.save(command);this.audit(actor,command.type,'success',{profile});return profile;}
   case 'security.deleteProfile':{this.profiles.delete(command.id);this.audit(actor,command.type,'success',{id:command.id});return {ok:true};}
   case 'security.accounts':return {items:(this.db.prepare('SELECT * FROM accounts ORDER BY created_at,id').all() as Account[]).map(row=>{const policy=accountAlbumPolicy(this.db,row.id);return {...this.present(row),permissionProfileId:row.role==='member'?this.profiles.selection(row.id,publicAccount(row).permissions):null,albumAccessMode:policy.mode,albumRules:policy.rules};})};
   case 'security.create':return this.exclusive(async()=>{if(command.role==='admin'&&!command.confirmAdmin)throw new Error('创建管理员需要明确确认');const hash=await passwordHash(command.password);this.assertCurrent(actor);const id=randomUUID();try{this.db.prepare('INSERT INTO accounts(id,username,role,password_hash,permissions_json,display_name) VALUES(?,?,?,?,?,?)').run(id,command.username.normalize('NFKC').toLocaleLowerCase(),command.role,hash,JSON.stringify(rolePresets.guest),command.displayName??command.username);}catch(error){if(String(error).includes('UNIQUE'))throw new Error('账号名已存在');throw error;}saveAccountAlbumPolicy(this.db,id,command.albumAccessMode??'all',[]);this.audit(actor,command.type,'success',{id,username:command.username,role:command.role});this.change();return {id};});
   case 'security.update':{
    const row=this.row(command.id);if(!row)throw new Error('账号不存在');if(row.role!=='admin'&&command.role==='admin'&&!command.confirmAdmin)throw new Error('提升为管理员需要明确确认');
    if(command.id===actor.id&&(!command.enabled||command.role!=='admin'))throw new Error('不能停用或降级当前管理员');
    if(row.role==='admin'&&row.enabled&&(!command.enabled||command.role!=='admin')&&(this.db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE role='admin' AND enabled=1").get() as {n:number}).n<=1)throw new Error('至少保留一个启用的管理员');
    this.profiles.assertSelection(command.permissionProfileId,command.permissions);
    const albumMode=command.albumAccessMode??accountAlbumPolicy(this.db,command.id).mode;
    for(const rule of command.albumRules)if(!this.db.prepare('SELECT 1 FROM albums WHERE id=?').get(rule.albumId))throw new Error('相册已变化，请刷新权限列表');
    this.db.transaction(()=>{this.db.prepare('UPDATE accounts SET display_name=?,role=?,enabled=?,permissions_json=?,policy_version=policy_version+1,auth_version=auth_version+? WHERE id=?').run(command.displayName??row.display_name,command.role,Number(command.enabled),JSON.stringify(command.permissions),command.enabled?0:1,command.id);this.db.prepare('DELETE FROM account_album_acl WHERE account_id=?').run(command.id);const insert=this.db.prepare('INSERT INTO account_album_acl VALUES(?,?,?,?)');for(const rule of command.albumRules)insert.run(command.id,rule.albumId,Number(rule.view),Number(rule.view&&rule.export));saveAccountAlbumPolicy(this.db,command.id,albumMode,command.albumRules);this.profiles.bind(command.id,command.role==='member'?command.permissionProfileId??null:null);this.audit(actor,command.type,'success',redact(command));})();this.change();return {ok:true};
   }
   case 'security.resetPassword':return this.exclusive(async()=>{if(!this.row(command.id))throw new Error('账号不存在');const hash=await passwordHash(command.password);this.assertCurrent(actor);this.db.prepare('UPDATE accounts SET password_hash=?,auth_version=auth_version+1 WHERE id=?').run(hash,command.id);this.audit(actor,command.type,'success',{id:command.id});if(command.id===actor.id)this.session=undefined;this.change();return {ok:true};});

   case 'security.audit':{const where="WHERE (?='' OR instr(actor_name,?)>0 OR instr(action,?)>0 OR instr(detail_json,?)>0) AND (?='' OR result=?)",args=[command.query,command.query,command.query,command.query,command.result,command.result];return {total:(this.db.prepare(`SELECT COUNT(*) AS n FROM security_audit ${where}`).get(...args) as {n:number}).n,items:this.db.prepare(`SELECT * FROM security_audit ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args,command.limit,command.offset)};}
   case 'security.auditItems':return {total:(this.db.prepare('SELECT COUNT(*) AS n FROM security_audit_items WHERE audit_id=?').get(command.id) as {n:number}).n,items:(this.db.prepare('SELECT file_json FROM security_audit_items WHERE audit_id=? ORDER BY ordinal LIMIT ? OFFSET ?').all(command.id,command.limit,command.offset) as {file_json:string}[]).map(row=>JSON.parse(row.file_json))};
   case 'security.verifyAudit':return this.verifyAudit();
   default:throw new Error('无效的账号操作');
  }
 }
 audit(actor:(Pick<PublicAccount,'id'|'username'>&Partial<Pick<PublicAccount,'displayName'>>)|null,action:string,result:string,detail:unknown,files:unknown[]=[]){
  return this.db.transaction(()=>{const previous=(this.db.prepare('SELECT hash FROM security_audit ORDER BY id DESC LIMIT 1').get() as {hash:string}|undefined)?.hash??'';
   const record={actor_id:actor?.id??null,actor_name:actor?.displayName??actor?.username??'未登录',action,result,detail_json:JSON.stringify({...redact(detail),actorLogin:actor?.username??null,filesHash:digest(files),fileCount:files.length}),created_at:new Date().toISOString(),previous_hash:previous};const hash=digest(record);
   const id=Number(this.db.prepare('INSERT INTO security_audit(actor_id,actor_name,action,result,detail_json,created_at,previous_hash,hash) VALUES(?,?,?,?,?,?,?,?)').run(...Object.values(record),hash).lastInsertRowid);const insert=this.db.prepare('INSERT INTO security_audit_items VALUES(?,?,?)');files.forEach((file,index)=>insert.run(id,index,JSON.stringify(file)));return id;
  })();
 }
 private verifyAudit(){let previous='',count=0;for(const row of this.db.prepare('SELECT * FROM security_audit ORDER BY id').iterate() as Iterable<any>){const {id,hash,...record}=row;if(record.previous_hash!==previous||digest(record)!==hash)return {ok:false,count,invalidId:id};const files=(this.db.prepare('SELECT file_json FROM security_audit_items WHERE audit_id=? ORDER BY ordinal').all(id) as {file_json:string}[]).map(item=>JSON.parse(item.file_json));if(digest(files)!==JSON.parse(record.detail_json).filesHash)return {ok:false,count,invalidId:id};previous=hash;count++;}return {ok:true,count};}
 async run<T>(actor:Principal,input:any,action:()=>Promise<T>){return this.context.run(actor,async()=>{if(actor.id==='local'){const value=await action();this.assertCurrent(actor);return value;}const sensitive=!/(?:\.(?:list|page|stats|filteredStats|timeline|media|tags|cardTags|thumbnail|previewPath|filePath|playbackItems|playlist|animation|details|albums|reveal|activity|result|settings|formats|nameSuggestions|recent|searchPreferences|search|cover|defaultCover|candidates|coverCandidates|ids|places|revision)|^health)$/u.test(input.type);
   const ids=[...new Set<string>([...(Array.isArray(input.mediaIds)?input.mediaIds:[]),...(input.type?.startsWith('media.')&&typeof input.id==='string'?[input.id]:[])])];
   const files=sensitive?(this.db.prepare('SELECT id,absolute_path AS path,file_name AS name,size_bytes AS sizeBytes,fingerprint FROM media WHERE id IN(SELECT value FROM json_each(?))').all(JSON.stringify(ids))):[];
   try{const result=await action();this.assertCurrent(actor);if(sensitive)this.audit(actor,input.type,'success',{command:redact(input),result:redact(result)},files);return result;}catch(error){if(sensitive)this.audit(actor,input.type,'failed',{command:redact(input),message:error instanceof Error?error.message:'操作未完成'},files);throw error;}
  });}
 jobActor(id:string){const row=this.db.prepare('SELECT account_id FROM task_actors WHERE task_id=?').get(id) as {account_id:string}|undefined;if(!row)return null;const account=this.row(row.account_id);if(!account?.enabled)throw new Error('任务账号已停用或删除，未继续执行');return {...publicAccount(account),authVersion:account.auth_version};}
}
