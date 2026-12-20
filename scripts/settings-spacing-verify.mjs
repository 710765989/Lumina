import {createServer} from 'node:net';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
import {controlSpacing} from './control-spacing.mjs';

const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'settings-spacing',{launchTimeout:60000});
console.log(qaRoot);
const timer=setTimeout(()=>void desktop.close(),150000),reports=[];
page.setDefaultTimeout(12000);
const nav=id=>page.locator('.sidebar [data-page="'+id+'"]').click();
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const section=id=>page.locator('.account-settings > [data-setting="account-'+id+'"]');
async function toggle(id){
 const group=section(id),expanded=await group.evaluate(el=>el.open);
 await group.locator(':scope > summary').click();
 await group.locator(':scope > summary[aria-label^="'+(expanded?'展开':'收起')+'"]').waitFor();
}
async function check(p,name){
 await p.waitForTimeout(200);
 const report=await p.evaluate(controlSpacing);
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 if(overflow>1)report.issues.push(['overflow',overflow]);
 if(report.issues.length)console.log(name,report.issues);
 reports.push({name,...report});
 await p.screenshot({path:path.join(qaRoot,name+'.png'),scale:'css'});
}
let phone;
try{
 await desktop.evaluate(({BrowserWindow})=>{
  const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html'));
  if(win.isMaximized())win.unmaximize();
  win.setContentSize(640,940);
 });
 await page.locator('.view-select').first().waitFor();
 await page.locator('button[title="切换黑色主题"]').click();
 await check(page,'desktop-dark');
 await nav('account');await toggle('setup');await toggle('setup');
 await nav('library');
 const probe=createServer();
 await new Promise(r=>probe.listen(0,'127.0.0.1',r));
 const port=probe.address().port;
 await new Promise(r=>probe.close(r));
 const state=await command({type:'lan.start',address:'127.0.0.1',port});
 const pair=await command({type:'lan.pair',accountId:'local'});
 const event=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow},url)=>{
  const w=new BrowserWindow({width:410,height:900,webPreferences:{nodeIntegration:false,contextIsolation:true,partition:'spacing-test'}});
  w.setContentSize(390,844);await w.loadURL(url);
 },state.url);
 phone=await event;phone.setDefaultTimeout(12000);
 phone.on('pageerror',e=>errors.push(e.message));
 await phone.getByLabel('配对码',{exact:true}).fill(pair.pairing.code);
 await button(phone,'连接图库').click();
 const view=phone.locator('.view-controls select');
 await view.waitFor();
 for(const theme of ['light','dark']){
  if(theme==='dark'){
   await button(phone,'更多').click();
   await phone.getByLabel('主题',{exact:true}).selectOption('dark');
   await check(phone,'more-dark');
   await button(phone,'图库').click();
  }
  for(const width of [430,390,320]){
   await desktop.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().startsWith('http:')).setContentSize(w,780),width);
   for(const lang of width===320?['en','ja','zh-CN']:['zh-CN']){
    await phone.locator('select.language').selectOption(lang);
    await view.selectOption(width===320?'masonry':'grid');
    await check(phone,'mobile-'+theme+'-'+width+'-'+lang);
   }
  }
 }
 await phone.close();phone=null;
 await command({type:'lan.stop'});
 console.log('PASS mobile');
 await command({type:'security.setup',username:'admin',displayName:'测试管理员',password:'password-123'});
 await command({type:'security.create',username:'member',displayName:'普通用户',password:'password-123'});
 await nav('account');
 const editor=page.locator('.account-permissions');
 await editor.waitFor();
 assert.equal(await page.locator('.account-settings > details').count(),7);
 await check(page,'account-dark');
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('index.html')).setContentSize(520,660));
 await page.locator('button[title="切换浅色主题"]').click();
 await check(page,'account-520');
 const name=editor.getByLabel('显示名',{exact:true});
 await name.fill('未保存的输入');await toggle('permissions');await toggle('permissions');
 assert.equal(await name.inputValue(),'未保存的输入');
 await button(page,'新建账号').click();
 const dialog=page.getByRole('dialog',{name:'新建账号',exact:true});
 await dialog.waitFor();await check(page,'account-dialog');
 await button(dialog,'取消').click();
 for(const id of ['login','current','permissions','hidden','recovery','vault','audit'])await toggle(id);
 await check(page,'account-collapsed');
 await nav('library');await nav('account');
 await section('current').waitFor();
 assert.equal(await page.locator('.account-settings > details[open]').count(),0);
 await toggle('current');
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('index.html')).setContentSize(640,940));
 await page.reload();await nav('account');
 await section('current').waitFor();
 assert.equal(await page.locator('.account-settings > details[open]').count(),1);
 await button(page,'退出登录').click();
 const card=page.locator('.auth-card');
 await card.getByLabel('账号名',{exact:true}).fill('member');
 await card.getByLabel('密码',{exact:true}).fill('password-123');
 await button(card,'登录').click();
 await nav('account');await section('current').waitFor();
 assert.equal(await page.locator('.account-settings > details').count(),1);
 await check(page,'account-member');
 console.log('PASS account');
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({reports,errors},null,2));
 assert.deepEqual(errors,[]);
 assert.deepEqual(reports.flatMap(r=>r.issues),[]);
}catch(error){
 await (phone||page).screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});
 throw error;
}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
