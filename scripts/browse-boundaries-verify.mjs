import {createRequire} from 'node:module';
import {mkdir,writeFile,utimes} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'browse-boundaries',{launchTimeout:60000});
const checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);};
const home=page.locator('.library-content'),scroll=home.locator('.grouped-media-scroll');
const canvas=home.locator('.grouped-media-canvas');
const button=(surface,name)=>surface.getByRole('button',{name,exact:true});
const album=(surface,id)=>surface.locator('[data-album-id="'+id+'"]');
let phone;
page.setDefaultTimeout(15000);
async function offset(start){
 await page.waitForFunction(value=>document.querySelector('.library-content .grouped-media-canvas')?.dataset.startOffset===String(value),start);
}
const visible=()=>scroll.evaluate(node=>{
 const bounds=node.getBoundingClientRect();
 const first=[...node.querySelectorAll('[data-media-id]')].find(el=>el.getBoundingClientRect().bottom>bounds.top+8);
 return {id:first?.dataset.mediaId,top:first?.getBoundingClientRect().top,scroll:node.scrollTop};
});
try{
 console.log(qaRoot);
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const folder=path.join(qaRoot,'photos');await mkdir(folder);
 const jpeg=await sharp({create:{width:144,height:96,channels:3,background:'#6585bc'}}).jpeg().toBuffer();
 for(let i=0;i<200;i++){
  const file=path.join(folder,'photo-'+i+'.jpg');
  await writeFile(file,jpeg);
  const date=new Date(i<90?'2026-10-12T12:00:00':i<170?'2025-01-12T12:00:00':'2020-04-12T12:00:00');
  await utimes(file,date,date);
 }
 await command({type:'roots.addAndScan',absolutePath:folder});
 const ids=await command({type:'media.playlist',source:{scope:'library',query:'',sortBy:'fileTime',sort:'desc'}});
 assert.equal(ids.length,200);
 const a=await command({type:'albums.folder',name:'A 上级',description:'包含 C 有内容的分支'});
 const b=await command({type:'albums.edit',name:'B 空相册',parentId:a.id});
 const c=await command({type:'albums.folder',name:'C 有内容的分支',parentId:a.id});
 const d=await command({type:'albums.edit',name:'D 有照片',description:'目录相册 · A 上级 / C 有内容的分支 / D 有照片',parentId:c.id});
 const e=await command({type:'albums.edit',name:'E 全部隐藏',parentId:a.id});
 const emptyRoot=await command({type:'albums.edit',name:'空白首页'});
 await command({type:'albums.addMedia',id:d.id,mediaIds:[ids[0]]});
 await command({type:'albums.addMedia',id:e.id,mediaIds:[ids[199]]});
 await command({type:'media.hide',id:ids[199]});
 await page.reload();
 await home.getByLabel('视图切换',{exact:true}).selectOption('time');
 const delayedDate=new Date(2026,10,1).getTime();
 await desktop.evaluate(({ipcMain},date)=>{
  const dispatch=ipcMain._invokeHandlers.get('lumina:command');
  ipcMain.removeHandler('lumina:command');
  ipcMain.handle('lumina:command',async(event,input)=>{
   if(!globalThis.__previousPageReached&&input.type==='media.search'&&input.timeBeforeMs===date&&input.offset===30&&input.limit===60){
    globalThis.__previousPageReached=true;
    await new Promise(resolve=>{globalThis.__allowPreviousPage=resolve;});
   }
   return dispatch(event,input);
  });
 },delayedDate);
 await button(home,'跳转到 2025-01').click();
 await offset(90);
 const before=await visible();
 assert.equal(before.id,ids[90]);
 for(let i=0;i<40&&!await desktop.evaluate(()=>Boolean(globalThis.__previousPageReached));i++)await page.waitForTimeout(50);
 assert(await desktop.evaluate(()=>Boolean(globalThis.__previousPageReached)),'未操作滚轮时也应该请求上方一页');
 await desktop.evaluate(()=>globalThis.__allowPreviousPage());
 await offset(30);
 const after=await visible();
 assert.equal(after.id,before.id);
 assert(Math.abs(after.top-before.top)<3);
 assert(after.scroll>before.scroll);
 await page.screenshot({path:path.join(qaRoot,'timeline-retained-position.png'),scale:'css'});
 await scroll.evaluate(node=>{node.scrollTop=Math.max(0,node.scrollTop-600);});
 assert.notEqual((await visible()).id,before.id);
 assert(Number(await canvas.getAttribute('data-total'))>=120);
 pass('不碰滚轮也会提前请求上方一页，返回时当前月份卡片保持原位，向上滚动直接显示前面的媒体');

 await page.locator('.sidebar [data-page="albums"]').click();
 await album(page,a.id).waitFor();
 const albumSearch=page.getByLabel('搜索相册',{exact:true});
 await albumSearch.fill('C 有内容的分支');
 await album(page,c.id).waitFor();
 assert.equal(await album(page,a.id).count(),0);
 assert.equal(await album(page,d.id).count(),0);
 assert.equal(await page.locator('.album-card-grid [data-album-id]').count(),1);
 await albumSearch.fill('');
 await album(page,a.id).waitFor();
 pass('桌面相册搜索只命中相册名称，不带出描述里提到该相册的父级和子级');
 assert.equal(await album(page,emptyRoot.id).count(),0);
 await album(page,a.id).click();
 await album(page,c.id).waitFor();
 assert.equal(await album(page,b.id).count(),0);
 assert.equal(await album(page,e.id).count(),0);
 await button(page,'显示空相册').click();
 await album(page,b.id).waitFor();
 assert.equal(await album(page,e.id).count(),0);
 await button(page,'显示空相册').click();
 await album(page,b.id).waitFor({state:'hidden'});
 const sidebar=page.locator('.sidebar');
 await sidebar.locator('[data-page="library"]').click();
 await button(home,'跳转到 2026-10').click();
 const photo=home.locator('[data-media-id="'+ids[1]+'"]');
 await photo.click();
 await button(home,'加入相册').click();
 const picker=page.getByRole('dialog',{name:'加入相册',exact:true});
 await picker.getByRole('checkbox',{name:/B 空相册/}).check();
 await button(picker,'加入相册').click();
 await picker.waitFor({state:'hidden'});
 await sidebar.locator('[data-page="albums"]').click();
 await album(page,b.id).click();
 await page.locator('.album-media-page').waitFor();
 await command({type:'media.hide',id:ids[1]});
 await page.locator('.album-media-page').waitFor({state:'hidden'});
 await album(page,c.id).waitFor();
 await album(page,b.id).waitFor({state:'hidden'});
 pass('桌面隐藏空相册和全隐藏子相册，保留有可见后代的分支，加入媒体后自动重新显示');

 const probe=createServer();
 await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;
 await new Promise(resolve=>probe.close(resolve));
 const state=await command({type:'lan.start',address:'127.0.0.1',port});
 const pair=await command({type:'lan.pair',accountId:'local'});
 const windowEvent=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow},url)=>{
  const win=new BrowserWindow({width:400,height:830,webPreferences:{nodeIntegration:false,contextIsolation:true,partition:'browse-boundaries-test'}});
  await win.loadURL(url);
 },state.url);
 phone=await windowEvent;
 phone.setDefaultTimeout(14000);
 phone.on('pageerror',error=>errors.push(error.message));
 await phone.getByLabel('配对码',{exact:true}).fill(pair.pairing.code);
 await button(phone,'连接图库').click();
 await button(phone,'相册').click();
 await album(phone,a.id).locator('button').first().click();
 await album(phone,c.id).waitFor();
 assert.equal(await album(phone,b.id).count(),0);
 assert.equal(await album(phone,e.id).count(),0);
 await album(phone,c.id).locator('button').first().click();
 await album(phone,d.id).waitFor();
 pass('模拟手机显示相同的有效相册层级，隐藏无内容的子相册');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors},null,2));
}catch(error){
 await (phone??page).screenshot({path:path.join(qaRoot,'failure.png'),scale:'css'}).catch(()=>{});
 throw error;
}finally{await desktop.close().catch(()=>{});}

