import {mkdir,readFile,rename,stat,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {loginRecordRequestSchema,savedLoginRecordsSchema,rememberedCredentialSchema,type StoredLoginRecord,type LoginRecordState,type LoginRecordRequest,type SecurityStatus} from '@lumina/contracts';

type Codec={available:()=>boolean;encrypt:(text:string)=>Buffer;decrypt:(value:Buffer)=>string};
const normalized=(value:string)=>value.trim().normalize('NFKC').toLocaleLowerCase();

// Passwords never leave the main process once remembered. Only DPAPI ciphertext
// is written to this device's user-data directory; library backups exclude it.
export class LoginRecords{
 private queue:Promise<unknown>=Promise.resolve();private autoAttempted=false;private warning='';
 constructor(private file:string,private codec:Codec,private command:(input:unknown)=>Promise<any>){}
 private exclusive<T>(work:()=>Promise<T>){const result=this.queue.then(work);this.queue=result.catch(()=>{});return result;}
 private async read(){
  let oversized=false;try{if((await stat(this.file)).size>1024*1024){oversized=true;throw Error();}const parsed=savedLoginRecordsSchema.safeParse(JSON.parse(await readFile(this.file,'utf8')));if(!parsed.success){oversized=true;throw Error();}return parsed.data.items;}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];if(oversized||error instanceof SyntaxError){try{await rename(this.file,`${this.file}.invalid-${randomUUID()}`);this.warning='本机登录记录损坏，已隔离旧文件，请重新输入账号和密码';return [];}catch{}}throw new Error('无法读取本机登录记录，请检查配置文件');}
 }
 private async write(items:StoredLoginRecord[]){
  await mkdir(path.dirname(this.file),{recursive:true});const temporary=`${this.file}.${randomUUID()}.tmp`;
  try{await writeFile(temporary,JSON.stringify({version:1,items:items.slice(0,50)}),{flag:'wx',mode:0o600});await rename(temporary,this.file);}
  catch{throw new Error('无法保存本机登录记录，请检查配置目录权限');}
  finally{await unlink(temporary).catch(()=>{});}
 }
 private public(items:StoredLoginRecord[]):LoginRecordState{return {canRememberPassword:this.codec.available(),warning:this.warning||undefined,items:items.map(({credential,...record})=>({...record,rememberPassword:Boolean(credential),autoLogin:Boolean(credential&&record.autoLogin)}))};}
 private async performLogin(request:Extract<LoginRecordRequest,{action:'login'}>){
  this.autoAttempted=true;const items=await this.read(),record=items.find(item=>normalized(item.username)===normalized(request.username));
  const remember=request.rememberPassword||request.autoLogin;
  if(remember&&!this.codec.available())throw new Error('当前系统无法安全保存密码，请取消记住密码后登录');
  let password=request.password,expectedAccountId:string|undefined,expectedAuthVersion:number|undefined;
  if(!password&&request.useSavedPassword&&record?.credential){
   try{if(!this.codec.available())throw Error();const saved=rememberedCredentialSchema.parse(JSON.parse(this.codec.decrypt(Buffer.from(record.credential,'base64'))));if(saved.accountId!==record.accountId)throw Error();password=saved.password;expectedAccountId=saved.accountId;expectedAuthVersion=saved.authVersion;}
   catch{delete record.credential;record.autoLogin=false;await this.write(items);throw new Error('已保存的密码无法读取，请手动输入密码');}
  }
  if(!password)throw new Error('请输入密码');
  let status:SecurityStatus;
  try{status=await this.command({type:'security.login',username:request.username,password,expectedAccountId,expectedAuthVersion});}
  catch(error){if(expectedAccountId&&record){delete record.credential;record.autoLogin=false;await this.write(items);}throw error;}
  if(!status.user||!status.enabled)throw new Error('登录状态已变化，请重试');
  const user=status.user;let credential:string|undefined;
  try{
   if(remember){const stamp=await this.command({type:'security.sessionStamp'});if(stamp.accountId!==user.id)throw Error();credential=this.codec.encrypt(JSON.stringify({accountId:user.id,authVersion:stamp.authVersion,password})).toString('base64');}
   const next:StoredLoginRecord={accountId:user.id,username:user.username,displayName:user.displayName,lastUsed:Date.now(),autoLogin:request.autoLogin,credential};
   await this.write([next,...items.filter(item=>item.accountId!==user.id&&normalized(item.username)!==normalized(user.username)).map(item=>request.autoLogin?{...item,autoLogin:false}:item)]);
  }catch(error){await this.command({type:'security.logout'}).catch(()=>{});throw new Error(error instanceof Error&&error.message==='无法保存本机登录记录，请检查配置目录权限'?error.message:'无法安全保存密码，请取消记住密码后重试');}
  finally{password='';}
  return status;
 }
 handle(input:unknown):Promise<any>{
  const request=loginRecordRequestSchema.parse(input);
  return this.exclusive(async()=>{
   if(request.action==='list')return this.public(await this.read());
   if(request.action==='login')return this.performLogin(request);
   if(request.action==='auto'){
    if(this.autoAttempted)return {attempted:false};this.autoAttempted=true;
    const status:SecurityStatus=await this.command({type:'security.status'});if(!status.enabled||status.user)return {attempted:false};
    const record=(await this.read()).find(item=>item.autoLogin&&item.credential);if(!record)return {attempted:false};
    try{return {attempted:true,status:await this.performLogin({action:'login',username:record.username,password:'',useSavedPassword:true,rememberPassword:true,autoLogin:true})};}
    catch{const remaining=await this.read();await this.write(remaining.map(item=>item.accountId===record.accountId?{...item,autoLogin:false}:item));return {attempted:true,error:'自动登录未完成，请手动输入密码登录'};}
   }
   const items=await this.read(),record=items.find(item=>item.accountId===request.accountId);
   if(request.action==='forget')await this.write(items.filter(item=>item.accountId!==request.accountId));
   else if(record){record.autoLogin=false;if(request.action==='forgetPassword')delete record.credential;await this.write(items);}
   return this.public(request.action==='forget'?items.filter(item=>item.accountId!==request.accountId):items);
  });
 }
 identity(status:SecurityStatus){this.autoAttempted=true;return this.exclusive(async()=>{if(!status.enabled||!status.user)return;const items=await this.read(),user=status.user,existing=items.find(item=>item.accountId===user.id);await this.write([{...existing,accountId:user.id,username:user.username,displayName:user.displayName,lastUsed:Date.now(),autoLogin:false,credential:undefined},...items.filter(item=>item.accountId!==user.id)]);});}
 stopAuto(){this.autoAttempted=true;return this.exclusive(async()=>{const items=await this.read();if(items.some(item=>item.autoLogin))await this.write(items.map(item=>({...item,autoLogin:false})));});}
 clearCredentials(){this.autoAttempted=true;return this.exclusive(async()=>{const items=await this.read();await this.write(items.map(({credential,...record})=>({...record,autoLogin:false})));});}
 rename(accountId:string,displayName:string){return this.exclusive(async()=>{const items=await this.read();if(items.some(item=>item.accountId===accountId))await this.write(items.map(item=>item.accountId===accountId?{...item,displayName}:item));});}
 invalidate(accountId:string,remove=false){return this.handle({action:remove?'forget':'forgetPassword',accountId});}
}
