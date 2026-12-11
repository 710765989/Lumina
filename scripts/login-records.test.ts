import {beforeEach,afterEach,it,expect} from 'vitest';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {rolePresets} from '../packages/contracts/src/index.js';
import {LoginRecords} from '../apps/desktop/src/login-records.js';
let root:string,file:string,records:LoginRecords,current:any,codec:any,loginCalls:number;
const accounts=new Map<string,any>(),secret='test-password-456';
const command=async(input:any)=>{
 if(input.type==='security.status')return {enabled:true,configured:true,user:current,expiresAt:null};
 if(input.type==='security.login'){
  loginCalls++;const account=accounts.get(input.username);
  if(!account||input.password!==secret||input.expectedAccountId!==undefined&&(input.expectedAccountId!==account.id||input.expectedAuthVersion!==account.authVersion))throw new Error('账号或密码错误');
  current={...account};return {enabled:true,configured:true,user:current,expiresAt:null};
 }
 if(input.type==='security.sessionStamp'){if(!current)throw Error('请先登录');return {accountId:current.id,authVersion:current.authVersion};}
 if(input.type==='security.logout'){current=null;return {enabled:true,configured:true,user:null,expiresAt:null};}
 throw Error('Unexpected test command');
};
const login=(username='admin',extra:any={})=>records.handle({action:'login',username,password:secret,...extra});
beforeEach(async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-login-'));file=path.join(root,'records.json');current=null;loginCalls=0;accounts.clear();
 for(const [username,id,displayName]of [['admin','a','管理员'],['viewer','b','儿子']])accounts.set(username!,{id,username,displayName,authVersion:1,role:username==='admin'?'admin':'member',enabled:true,permissions:rolePresets.guest,version:1});
 const key=randomBytes(32);codec={available:()=>true,encrypt:(text:string)=>{const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,cipher.update(text,'utf8'),cipher.final(),cipher.getAuthTag()]);},decrypt:(bytes:Buffer)=>{const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(-16));return Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]).toString('utf8');}};
 records=new LoginRecords(file,codec,command);
});
afterEach(async()=>{await rm(root,{recursive:true,force:true});});
it('remembers successful account identities, defaults to manual passwords and never stores failed logins',async()=>{
 await login();await login('viewer');const state=await records.handle({action:'list'});expect(state.items.map((record:any)=>record.username)).toEqual(['viewer','admin']);expect(state.items[0]).toMatchObject({displayName:'儿子',rememberPassword:false,autoLogin:false});expect(await readFile(file,'utf8')).not.toContain(secret);
 await expect(login('missing')).rejects.toThrow('账号或密码');expect((await records.handle({action:'list'})).items).toHaveLength(2);
});
it('stores only encrypted credentials and reuses them in main without returning passwords to the renderer',async()=>{
 await login('admin',{rememberPassword:true});const disk=await readFile(file,'utf8');expect(disk).not.toContain(secret);expect(JSON.parse(disk).items[0].credential).toBeTruthy();const state=await records.handle({action:'list'});expect(state.items[0].rememberPassword).toBe(true);expect(JSON.stringify(state)).not.toContain('credential');expect(JSON.stringify(state)).not.toContain(secret);
 current=null;await records.handle({action:'login',username:'admin',password:'',useSavedPassword:true,rememberPassword:true});expect(current.id).toBe('a');
});
it('automatically authenticates at most once per launch, and explicit logout stops automatic sign-in',async()=>{
 await login('admin',{autoLogin:true});current=null;records=new LoginRecords(file,codec,command);const before=loginCalls;const results=await Promise.all([records.handle({action:'auto'}),records.handle({action:'auto'})]);expect(results.filter(value=>value.attempted)).toHaveLength(1);expect(loginCalls-before).toBe(1);
 await records.stopAuto();current=null;records=new LoginRecords(file,codec,command);expect((await records.handle({action:'auto'})).attempted).toBe(false);expect((await records.handle({action:'list'})).items[0]).toMatchObject({rememberPassword:true,autoLogin:false});
});
it('retains only one auto-login account and revokes saved options immediately',async()=>{
 await login('admin',{autoLogin:true});await login('viewer',{autoLogin:true});let state=await records.handle({action:'list'});expect(state.items.filter((row:any)=>row.autoLogin).map((row:any)=>row.username)).toEqual(['viewer']);await records.handle({action:'disableAuto',accountId:'b'});state=await records.handle({action:'list'});expect(state.items[0]).toMatchObject({rememberPassword:true,autoLogin:false});await records.handle({action:'forgetPassword',accountId:'b'});expect((await records.handle({action:'list'})).items[0]).toMatchObject({rememberPassword:false,autoLogin:false});
});
it('removing a history row deletes its saved secret but does not delete the actual account',async()=>{
 await login('admin',{autoLogin:true});await records.handle({action:'forget',accountId:'a'});expect((await records.handle({action:'list'})).items).toEqual([]);expect(accounts.has('admin')).toBe(true);current=null;records=new LoginRecords(file,codec,command);expect((await records.handle({action:'auto'})).attempted).toBe(false);await login();
});
it('invalidates saved credentials after a password version change or account recreation, even for the same password',async()=>{
 await login('admin',{autoLogin:true});accounts.get('admin').authVersion++;current=null;records=new LoginRecords(file,codec,command);expect((await records.handle({action:'auto'})).error).toMatch('手动输入');expect((await records.handle({action:'list'})).items[0]).toMatchObject({rememberPassword:false,autoLogin:false});expect(current).toBeNull();
 await login('admin',{rememberPassword:true});accounts.get('admin').id='new-a';current=null;await expect(records.handle({action:'login',username:'admin',password:'',useSavedPassword:true})).rejects.toThrow('账号或密码');expect(current).toBeNull();
});
it('refuses plaintext fallback when encryption is unavailable, but still supports ordinary manual login',async()=>{
 codec.available=()=>false;await expect(login('admin',{rememberPassword:true})).rejects.toThrow('无法安全保存');expect(loginCalls).toBe(0);await login();expect((await records.handle({action:'list'})).canRememberPassword).toBe(false);expect(await readFile(file,'utf8')).not.toContain(secret);
});
it('clears unreadable saved secrets and stops retrying failed automatic sign-in',async()=>{
 await login('admin',{autoLogin:true});current=null;codec.decrypt=()=>{throw Error('another Windows profile');};records=new LoginRecords(file,codec,command);const before=loginCalls;expect((await records.handle({action:'auto'})).error).toMatch('手动输入');expect(loginCalls).toBe(before);expect((await records.handle({action:'list'})).items[0]).toMatchObject({rememberPassword:false,autoLogin:false});expect((await records.handle({action:'auto'})).attempted).toBe(false);
});
it('quarantines damaged history without blocking a fresh manual sign-in',async()=>{
 await writeFile(file,'broken-json');const state=await records.handle({action:'list'});expect(state.items).toEqual([]);expect(state.warning).toMatch('已隔离');expect((await readdir(root)).some(name=>name.includes('.invalid-'))).toBe(true);await login();expect((await records.handle({action:'list'})).items[0].username).toBe('admin');
});
it('rolls back a new session if secure storage fails, and clears all secrets when account sign-in is disabled',async()=>{
 codec.encrypt=()=>{throw Error('encryption failure');};await expect(login('admin',{rememberPassword:true})).rejects.toThrow('无法安全保存');expect(current).toBeNull();
 await login();await records.clearCredentials();expect((await records.handle({action:'list'})).items[0]).toMatchObject({rememberPassword:false,autoLogin:false});
});
