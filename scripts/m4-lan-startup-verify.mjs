import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),executable=path.resolve(process.argv[2]),password='isolated-password-456';
let {desktop,page,qaRoot,command,errors}=await launchIsolated(executable,'m4-lan-startup');
const userData=path.join(qaRoot,'user-data'),checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);};
let timer=setTimeout(()=>void desktop.close(),180000);
async function until(check){const began=Date.now();while(!await check()){if(Date.now()-began>25000)throw Error('等待隔离验收状态超时');await new Promise(resolve=>setTimeout(resolve,100));}}
async function settings(){await page.locator('.sidebar .nav-item').filter({hasText:'常规'}).click();await page.locator('#lan-settings select').first().waitFor();return page.locator('#lan-settings');}
async function restart(){
 clearTimeout(timer);await desktop.close();const {_electron}=require(process.env.LUMINA_PLAYWRIGHT_PATH),env={...process.env,LUMINA_TEST_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({executablePath:executable,args:[`--user-data-dir=${userData}`],env,timeout:20000});timer=setTimeout(()=>void desktop.close(),180000);
 await until(async()=>{for(const win of desktop.windows())if(await win.locator('.auth-card').count().catch(()=>0)){page=win;return true;}return false;});
 page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));command=input=>page.evaluate(value=>window.lumina.command(value),input);
 assert.equal(path.resolve(await desktop.evaluate(({app})=>app.getPath('userData'))),path.resolve(userData));
}
async function login(){await command({type:'security.login',username:'admin',password});await page.locator('.app-header').waitFor();}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'3.2.47');await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const admin=(await command({type:'security.setup',username:'admin',displayName:'测试管理员',password})).user.id,user=await command({type:'security.create',username:'phone',displayName:'手机查看',password});
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 await command({type:'lan.configure',address:'127.0.0.1',port,accountId:user.id});let lan=await settings();
 assert.equal(await lan.getByLabel('网络地址',{exact:true}).inputValue(),'127.0.0.1');assert.equal(await lan.getByLabel('端口',{exact:true}).inputValue(),String(port));assert.equal(await lan.getByLabel('授权查看范围',{exact:true}).inputValue(),user.id);assert.equal(await lan.getByLabel('启动时自动开启局域网查看',{exact:true}).isChecked(),false);pass('上次地址、端口及授权范围默认选中，自动开启默认关闭');
 await lan.getByLabel('授权查看范围',{exact:true}).selectOption(admin);await until(async()=>(await command({type:'lan.status'})).preferences.accountId===admin);await lan.getByLabel('授权查看范围',{exact:true}).selectOption(user.id);await until(async()=>(await command({type:'lan.status'})).preferences.accountId===user.id);
 await lan.getByLabel('启动时自动开启局域网查看',{exact:true}).check();await until(async()=>(await command({type:'lan.status'})).preferences.autoStart);assert.equal((await command({type:'lan.status'})).running,false);await lan.scrollIntoViewIfNeeded();await lan.screenshot({path:path.join(qaRoot,'lan-auto-start.png')});pass('授权选择即时记忆，自动开启选项保存后下次启动生效');
 await restart();const url=`http://127.0.0.1:${port}`;await until(async()=>fetch(url+'/api/ping').then(response=>response.ok,()=>false));assert.equal(await page.locator('.auth-card').count(),1);pass('重启后无需打开设置或登录桌面，局域网服务已自动开启');
 await login();const status=await command({type:'lan.status'});assert(status.running);assert.equal(status.url,url);assert.equal(status.preferences.accountId,user.id);assert.equal(status.pairing,null);assert.deepEqual(status.devices,[]);lan=await settings();assert.equal(await lan.getByLabel('启动时自动开启局域网查看',{exact:true}).isChecked(),true);assert.equal(await lan.getByLabel('授权查看范围',{exact:true}).inputValue(),user.id);pass('自动开启使用原地址和授权范围，不恢复旧会话或配对码');
 await lan.getByRole('button',{name:'关闭局域网查看',exact:true}).click();await until(async()=>!(await command({type:'lan.status'})).running);assert((await command({type:'lan.status'})).preferences.autoStart);await lan.getByLabel('启动时自动开启局域网查看',{exact:true}).uncheck();await until(async()=>!(await command({type:'lan.status'})).preferences.autoStart);pass('可停止本次服务，也可独立关闭下次自动开启');
 await restart();await login();const off=await command({type:'lan.status'});assert.equal(off.running,false);assert.equal(off.preferences.autoStart,false);assert.equal(off.preferences.address,'127.0.0.1');assert.equal(off.preferences.port,port);assert.equal(off.preferences.accountId,user.id);lan=await settings();assert.equal(await lan.getByLabel('授权查看范围',{exact:true}).inputValue(),user.id);pass('关闭自动开启后再次重启保持关闭，地址和范围仍保留');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version:'3.2.47',localOnly:true,realUserDatabaseAccessed:false,checks,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}
finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
