import {parseSecurityOptions} from './security-cli-options.js';
import {userErrorMessage,m3SecurityMessages} from '@lumina/core';
import path from 'node:path';
import {existsSync,readFileSync} from 'node:fs';
let piped:AsyncIterator<string>|undefined;let pipedReader:ReturnType<typeof createInterface>|undefined;
import {createInterface} from 'node:readline/promises';
import {openDatabase,closeDatabase} from '@lumina/storage';
import {LibraryService} from '@lumina/core';
import {activeDatabase,acquireCoreLease} from '@lumina/core';
import {connectSecurityPipe} from '@lumina/core';
let language='zh-CN';const text=(value:string)=>language==='en'?m3SecurityMessages[value]?.[0]??value:language==='ja'?m3SecurityMessages[value]?.[1]??value:value;
async function prompt(label:string,secret=false){label=text(label);
 if(!process.stdin.isTTY){pipedReader??=createInterface({input:process.stdin,crlfDelay:Infinity});piped??=pipedReader[Symbol.asyncIterator]();const line=await piped.next();if(line.done)throw new Error('输入已结束');return secret?line.value:line.value.trim();}
 if(!secret){const reader=createInterface({input:process.stdin,output:process.stdout});try{return (await reader.question(label)).trim();}finally{reader.close();}}
 process.stdout.write(label);return new Promise<string>((resolve,reject)=>{let value='';process.stdin.setRawMode(true);process.stdin.resume();process.stdin.setEncoding('utf8');const read=(bytes:string)=>{for(const char of bytes){if(char==='\u0003'){stop();reject(new Error('已取消'));return;}if(char==='\r'||char==='\n'){stop();resolve(value);return;}if(char==='\u007f'||char==='\b')value=value.slice(0,-1);else if(char>=' ')value+=char;}};function stop(){process.stdin.off('data',read);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');}process.stdin.on('data',read);});
}
async function main(){
 const options=parseSecurityOptions(process.argv.length>2?process.argv.slice(2):['--help']),{values,group,action}=options;
 if(options.help){console.log('Lumina-cli status | accounts list/enable/disable | root reset-password/set-role/unlock-vault | audit list/export | index check/rebuild | export metadata\n--data <path> --lang <zh-CN|en|ja> --username <name> --directory <path> --role <admin|member> --query <text> --result <success|denied|failed> --offset <n> --limit <1..100> --from <YYYY-MM-DD> --to <YYYY-MM-DD> --yes\n'+text('恢复码和密码在提示后输入，不要写进命令行。'));return;}
 const userData=values.data??path.join(process.env.APPDATA??process.cwd(),'Lumina');
 if(values.lang)language=values.lang;else try{language=JSON.parse(readFileSync(path.join(userData,'ui-language.json'),'utf8')).language;}catch{}
 const profile=path.resolve(userData,'data','lumina.db');let service:LibraryService|undefined,release:(()=>void)|undefined,db:ReturnType<typeof openDatabase>|undefined;
 async function request(command:unknown){const live=await connectSecurityPipe(profile,command);if(live.connected)return live.data;if(!service){release=acquireCoreLease(profile);const database=await activeDatabase(profile);if(!existsSync(database))throw new Error('找不到图库数据库，请用 --data 指定现有用户数据目录');if(database!==profile){const first=release,second=acquireCoreLease(database);release=()=>{second();first();};}
 db=openDatabase(database);service=new LibraryService(db,undefined,{profileDatabase:profile,maintenanceOnly:true});}return service.handle(command);}
 try{
  if(group==='status'){const value=await request({type:'security.status'});console.log(JSON.stringify({configured:value.configured,signInEnabled:value.enabled},null,2));return;}
  const recoveryCode=await prompt('账号救援恢复码：',true);const list=await request({type:'recovery.accounts',recoveryCode});
  if(group==='accounts'&&action==='list'){console.log(JSON.stringify(list,null,2));return;}
  let command:any;
  if(group==='audit'&&action==='export'||group==='export'&&action==='metadata'){const directory=values.directory??path.resolve(await prompt('输出目录：'));command={type:group==='audit'?'audit.export':'recovery.exportMetadata',directory,recoveryCode,...group==='audit'?{query:values.query??'',result:values.result??'',from:values.from?new Date(values.from+'T00:00:00').toISOString():undefined,to:values.to?new Date(values.to+'T23:59:59.999').toISOString():undefined}:{}};}
  else if(group==='audit'&&action==='list'){console.log(JSON.stringify(await request({type:'recovery.audit',recoveryCode,query:values.query??'',result:values.result??'',limit:Number(values.limit??10),offset:Number(values.offset??0)}),null,2));return;}
  else if(group==='index')command={type:'recovery.checkIndex',recoveryCode,repair:action==='rebuild',confirm:true};
  else{const username=values.username??await prompt('目标账号名：'),account=list.items.find((row:any)=>row.username.normalize('NFKC').toLocaleLowerCase()===username.normalize('NFKC').toLocaleLowerCase());if(!account)throw new Error('账号不存在');
   if(group==='root'&&action==='reset-password'){const password=await prompt('新密码（至少8个字符）：',true),again=await prompt('再次输入新密码：',true);if(password!==again)throw new Error('两次输入的密码不一致');command={type:'recovery.resetPassword',id:account.id,password,recoveryCode,confirm:true};}
   else if(group==='root'&&action==='set-role'){const role=values.role??await prompt('角色（admin / member）：');command={type:'recovery.setAccount',id:account.id,role,enabled:Boolean(account.enabled),recoveryCode,confirm:true};}
   else if(group==='accounts'&&['enable','disable'].includes(action??''))command={type:'recovery.setAccount',id:account.id,role:account.role,enabled:action==='enable',recoveryCode,confirm:true};
   else if(group==='root'&&action==='unlock-vault'){const password=await prompt('目标管理员当前密码：',true),vaultCode=await prompt('独立保险库恢复码：',true);command={type:'recovery.restoreVault',username,password,recoveryCode,vaultRecoveryCode:vaultCode,confirm:true};}
   else throw new Error('不支持的救援命令');
  }
  if(!options.yes&&!(group==='index'&&action==='check')&&await prompt('确认执行本次救援操作？输入 YES：')!=='YES')throw new Error('已取消');console.log(JSON.stringify(await request(command),null,2));
 }finally{pipedReader?.close();service?.close();if(db)closeDatabase(db);release?.();}
}
void main().catch(error=>{process.stderr.write(text(userErrorMessage(error))+'\n');process.exitCode=1;});
