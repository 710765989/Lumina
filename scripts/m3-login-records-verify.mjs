import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),executable=path.resolve(process.argv[2]);
let {desktop,page,qaRoot,command,errors}=await launchIsolated(executable,'m3-login-records');
const checks=[],pass=message=>{checks.push(message);console.log('PASS '+message);};
const secret='isolated-password-456',userData=path.join(qaRoot,'user-data'),recordFile=path.join(userData,'login-records.json');
let timer=setTimeout(()=>void desktop.close(),240000);
page.setDefaultTimeout(15000);
const records=request=>page.evaluate(input=>window.lumina.loginRecords(input),request);
const list=()=>records({action:'list'});
async function login(username='viewer',{remember=false,auto=false,saved=false}={}){
 await page.waitForFunction(()=>document.querySelector('.auth-card')?.getAttribute('aria-busy')!=='true');
 const card=page.locator('.auth-card');
 const row=page.locator('.login-record').filter({hasText:username});
 if(await row.count())await row.locator('.login-record-select').click();else await card.getByLabel('账号名',{exact:true}).fill(username);
 await card.getByLabel('密码',{exact:true}).fill(saved?'':secret);
 await card.getByLabel('记住密码',{exact:true}).setChecked(remember);
 await card.getByLabel('自动登录',{exact:true}).setChecked(auto);
 await card.getByRole('button',{name:'登录',exact:true}).click();
 await page.locator('.app-header').waitFor();await list();
 assert.equal((await command({type:'security.status'})).user.username,username);
}
async function logout(){await command({type:'security.logout'});await page.locator('.auth-card').waitFor();await page.getByRole('button',{name:'登录',exact:true}).waitFor();await list();}
async function restart(auth=true){
 await list();clearTimeout(timer);await desktop.close();
 const {_electron}=require(process.env.LUMINA_PLAYWRIGHT_PATH||'playwright'),env={...process.env,LUMINA_TEST_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({executablePath:executable,args:[`--user-data-dir=${userData}`],env,timeout:20000});timer=setTimeout(()=>void desktop.close(),180000);
 const start=Date.now();while(Date.now()-start<25000){page=desktop.windows().find(win=>win.url().includes('index.html'))??desktop.windows()[0];if(page&&await page.locator(auth?'.auth-card':'.app-header').count().catch(()=>0))break;await new Promise(resolve=>setTimeout(resolve,80));}
 await page.locator(auth?'.auth-card':'.app-header').waitFor();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));command=request=>page.evaluate(input=>window.lumina.command(input),request);
 if(auth)await page.waitForFunction(()=>{const card=document.querySelector('.auth-card');return card&&card.getAttribute('aria-busy')!=='true'&&!card.querySelector('input').disabled;});
}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'3.2.0');
 assert.equal(await desktop.evaluate(({safeStorage})=>safeStorage.isEncryptionAvailable()),true);
 await command({type:'security.setup',username:'admin',displayName:'管理员',password:secret});await page.locator('.app-header').waitFor();
 const viewer=await command({type:'security.create',username:'viewer',displayName:'儿子',password:secret});await logout();
 assert.equal(await page.getByLabel('密码',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('记住密码',{exact:true}).isChecked(),false);assert.equal(await page.getByLabel('自动登录',{exact:true}).isChecked(),false);
 assert.equal((await list()).items[0].username,'admin');pass('默认只记账号，密码为空，两项偏好默认关闭');

 await login();await logout();assert.equal((await list()).items[0].displayName,'儿子');assert.equal(await page.getByLabel('密码',{exact:true}).inputValue(),'');
 await page.getByRole('button',{name:'删除登录记录 viewer',exact:true}).click();assert(!(await list()).items.some(row=>row.username==='viewer'));await login();await logout();
 pass('显示名和登录名同时展示，×只移除本机记录，真实账号仍能登录');

 await login('viewer',{remember:true});await restart();
 assert.equal(await page.getByLabel('密码',{exact:true}).inputValue(),'');assert.match(await page.getByLabel('密码',{exact:true}).getAttribute('placeholder'),/已记住密码/);assert.equal(await page.getByLabel('记住密码',{exact:true}).isChecked(),true);
 const savedText=await readFile(recordFile,'utf8'),stored=JSON.parse(savedText).items.find(row=>row.username==='viewer');assert(stored.credential);assert(!savedText.includes(secret));assert(!(JSON.stringify(await list())).includes('credential'));assert(!(JSON.stringify(await list())).includes(secret));
 const decrypted=await desktop.evaluate(({safeStorage},encoded)=>safeStorage.decryptString(Buffer.from(encoded,'base64')),stored.credential);assert.equal(JSON.parse(decrypted).password,secret);assert.equal(JSON.parse(decrypted).accountId,viewer.id);
 const webState=await page.evaluate(()=>JSON.stringify({...localStorage}));assert(!webState.includes(secret));
 await login('viewer',{remember:true,saved:true});await logout();pass('真实重启后保留密码，Windows DPAPI密文可解密但界面与本地网页存储不含密码');

 await page.getByLabel('记住密码',{exact:true}).uncheck();assert.equal((await list()).items.find(row=>row.username==='viewer').rememberPassword,false);await restart();assert.equal(await page.getByLabel('记住密码',{exact:true}).isChecked(),false);assert.equal(await page.getByRole('button',{name:'登录',exact:true}).isDisabled(),true);
 pass('取消记住密码立即清除密文，重启后必须重新输入');

 await login('viewer',{auto:true});assert.equal((await list()).items.find(row=>row.username==='viewer').autoLogin,true);await restart(false);assert.equal((await command({type:'security.status'})).user.username,'viewer');await list();
 pass('自动登录同时记住密码，关闭并重启实际EXE可自动进入正确账号');
 await logout();assert.equal((await list()).items.find(row=>row.username==='viewer').autoLogin,false);await restart();assert.equal((await command({type:'security.status'})).user,null);assert.equal(await page.getByLabel('自动登录',{exact:true}).isChecked(),false);
 pass('主动退出登录关闭自动登录，下次启动仍停留登录页');

 await login('admin');await command({type:'security.resetPassword',id:viewer.id,password:secret});assert.equal((await list()).items.find(row=>row.username==='viewer').rememberPassword,false);await logout();
 pass('管理员重设同一密码也撤销旧的记住密码，保留账号记录');
 for(const [language,title,remember,auto] of [['en','Sign in to Lumina','Remember password','Sign in automatically'],['ja','Lumina にログイン','パスワードを保存','自動ログイン'],['zh-CN','登录 Lumina','记住密码','自动登录']]){
  await page.evaluate(language=>localStorage.setItem('lumina.ui.language',language),language);await page.reload();await page.getByRole('heading',{name:title,exact:true}).waitFor();await page.getByLabel(remember,{exact:true}).waitFor();await page.getByLabel(auto,{exact:true}).waitFor();await page.screenshot({path:path.join(qaRoot,'login-'+language+'.png')});
 }
 pass('登录记录、密码选项及移除按钮支持中文、英文、日文');

 await login('viewer',{remember:true});await logout();await login('admin');await command({type:'security.disable',password:secret});const cleared=await list();assert(cleared.items.length>=2);assert(cleared.items.every(row=>!row.rememberPassword&&!row.autoLogin));
 pass('关闭账号登录清除全部已存密码和自动登录，账号历史保留');
 const logs=await readFile(path.join(userData,'lumina-main.log'),'utf8');assert(!logs.includes(secret));assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version:'3.2.0',localOnly:true,realWindowsEncryption:true,checks,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,count:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page?.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(timer);await desktop.close();}
