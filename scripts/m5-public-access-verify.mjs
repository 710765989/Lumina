import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer as tlsServer} from 'node:https';
import {createServer,request} from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url);
const sharp=require('../apps/desktop/node_modules/sharp'),forge=require('../packages/core/node_modules/node-forge');
const host='gallery.example.test';
const listen=async server=>{
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 return server.address().port;
};
const keys=forge.pki.rsa.generateKeyPair(2048),cert=forge.pki.createCertificate();
cert.publicKey=keys.publicKey;cert.serialNumber='01';
cert.validity.notBefore=new Date(Date.now()-60000);cert.validity.notAfter=new Date(Date.now()+3600000);
cert.setSubject([{name:'commonName',value:host}]);cert.setIssuer(cert.subject.attributes);
cert.setExtensions([{name:'subjectAltName',altNames:[{type:2,value:host}]}]);cert.sign(keys.privateKey,forge.md.sha256.create());
const pem=forge.pki.certificateToPem(cert);
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m5-public-access',{mapPublicTestHost:true});
const checks=[],pass=title=>{checks.push(title);console.log('PASS '+title);};
const timer=setTimeout(()=>void desktop.close(),150000);
const probe=createServer(),port=await listen(probe);
await new Promise(resolve=>probe.close(resolve));
let secret='',phone;
const proxy=tlsServer({cert:pem,key:forge.pki.privateKeyToPem(keys.privateKey)},(client,res)=>{
 if(!secret){res.writeHead(503);res.end();return;}
 const upstream=request({hostname:'127.0.0.1',port,method:client.method,path:client.url,agent:false,
  headers:{...client.headers,'x-lumina-proxy-key':secret}},response=>{
   res.writeHead(response.statusCode,response.headers);response.pipe(res);
  });
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});
 client.pipe(upstream);
});
const origin='https://'+host+':'+await listen(proxy);
const panel=page.locator('.public-access'),button=name=>panel.getByRole('button',{name,exact:true});
const settings=async()=>{await page.locator('.sidebar .nav-item').filter({hasText:'常规'}).click();await panel.waitFor();};
const password='isolated-password-123';
page.setDefaultTimeout(14000);
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 await settings();
 assert(await button('生成代理密钥').isDisabled());assert(await button('保存并开启公网访问').isDisabled());
 pass('未启用账号时公网入口默认关闭，不能开启');
 await page.locator('.sidebar .nav-item').filter({hasText:'图库'}).first().click();
 const root=path.join(qaRoot,'fixture');await mkdir(root);
 await sharp({create:{width:320,height:240,channels:3,background:'#4f89ab'}}).jpeg().toFile(path.join(root,'one.jpg'));
 await command({type:'roots.addAndScan',absolutePath:root});
 for(let n=0;n<200;n++){
  if(!(await command({type:'tasks.list'})).some(t=>['running','queued'].includes(t.status)))break;
  await page.waitForTimeout(100);
 }
 await command({type:'security.setup',username:'admin',password});
 await settings();
 await panel.getByLabel('公网地址').fill('http://gallery.example.test');
 await panel.getByRole('alert').waitFor();
 await panel.getByLabel('公网地址').fill(origin);await panel.getByLabel('本机后端端口').fill(String(port));
 assert.equal(await panel.locator('input:checked').count(),0);
 await button('生成代理密钥').click();
 secret=await panel.getByLabel('代理密钥',{exact:true}).inputValue();assert(/^[0-9a-f]{64}$/u.test(secret));
 await button('隐藏密钥').click();assert.equal(await panel.locator('input[readonly]').count(),0);
 assert(!JSON.stringify(await command({type:'lan.publicStatus'})).includes(secret));
 pass('拒绝 HTTP，一次性密钥隐藏，写入、分享及自启动默认关闭');
 await button('保存并开启公网访问').click();await button('关闭公网访问').waitFor();
 assert.equal((await command({type:'lan.publicStatus'})).backendUrl,'http://127.0.0.1:'+port);
 assert.equal((await command({type:'lan.status'})).running,false);
 await panel.screenshot({path:path.join(qaRoot,'public-panel.png')});
 pass('独立公网后端开启，局域网仍关闭');
 const next=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow,session},{origin,host,pem})=>{
  const s=session.fromPartition('public-test-'+Date.now());
  s.setCertificateVerifyProc((request,callback)=>callback(request.hostname===host&&request.certificate.data.replace(/\s/gu,'')===pem.replace(/\s/gu,'')?0:-2));
  const win=new BrowserWindow({width:410,height:900,show:true,webPreferences:{nodeIntegration:false,contextIsolation:true,session:s}});
  win.setContentSize(390,844);await win.loadURL(origin);
 },{origin,host,pem});
 phone=await next;phone.setDefaultTimeout(15000);phone.on('pageerror',error=>errors.push(error.message));
 const login=phone.getByLabel('登录账号',{exact:true});
 await login.waitFor();assert.equal(await phone.locator('.auth-tabs,.pair-code,.certificate-help').count(),0);
 assert(await phone.evaluate(()=>isSecureContext));await phone.screenshot({path:path.join(qaRoot,'public-login.png')});
 await phone.locator('.login-help').click();await phone.locator('.more-page').waitFor();
 assert.equal(await phone.locator('.certificate-help,.connection-help').count(),0);
 await phone.getByRole('button',{name:'返回登录'}).click();
 pass('隔离 HTTPS 代理加载手机页，仅提供账号登录，隐藏局域网证书及配对');
 async function signIn(){
  await login.fill('admin');await phone.getByLabel('密码',{exact:true}).fill(password);
  await phone.getByRole('button',{name:'登录并查看'}).click();
  await phone.locator('.media-card').first().waitFor();
 }
 await signIn();await phone.waitForFunction(()=>document.querySelector('.media-card img')?.naturalWidth>0);
 const rights=await phone.evaluate(async()=>await (await fetch('/api/permissions')).json());
 assert(rights.publicAccess&&!rights.editTags&&!rights.upload&&!rights.sharing&&!rights.deleteMedia);
 assert.equal((await command({type:'lan.publicStatus'})).devices.length,1);
 await phone.locator('.disconnect').click();await login.waitFor();
 await signIn();await button('断开设备').click();await login.waitFor({timeout:20000});
 pass('手机登录加载缩略图、只读权限、退出、重登及桌面断开设备');
 await button('关闭公网访问').click();await button('保存并开启公网访问').waitFor();
 assert.equal((await command({type:'lan.publicStatus'})).running,false);
 assert.equal(await phone.evaluate(async()=>(await fetch('/api/session')).status),502);
 pass('停止后本机代理无法再连接后端');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,localOnly:true,checks,errors},null,2));
 console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);if(phone)await phone.screenshot({path:path.join(qaRoot,'phone-failure.png')}).catch(()=>{});throw error;}
finally{secret='';clearTimeout(timer);proxy.close();proxy.closeAllConnections();await desktop.close().catch(()=>{});}
