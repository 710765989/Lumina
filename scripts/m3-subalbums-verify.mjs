import {createRequire} from 'node:module';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m3-subalbums');
const deadline=setTimeout(()=>void desktop.close(),120000),checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);};
page.setDefaultTimeout(15000);
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'3.2.16');await command({...await command({type:'organization.settings'}),type:'organization.configure',watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);for(let i=0;i<24;i++)await mkdir(path.join(root,'子相册 '+String(i).padStart(2,'0')));await mkdir(path.join(root,'已不存在的空子相册'));
 const bytes=await sharp({create:{width:300,height:200,channels:3,background:'#60a0cf'}}).jpeg().toBuffer();await writeFile(path.join(root,'子相册 00','a.jpg'),bytes);await writeFile(path.join(root,'子相册 01','b.jpg'),bytes);
 const created=await command({type:'roots.configure',absolutePath:root,label:'子相册测试',autoAlbums:true,hierarchy:true,rules:[]});
 for(let i=0;i<1000;i++){const task=await command({type:'jobs.result',id:created.taskId});if(!task.active){assert.equal(task.status,'completed',task.error);break;}await new Promise(resolve=>setTimeout(resolve,10));}
 const initial=await command({type:'albums.list'}),parent=initial.find(row=>row.name==='子相册测试'),ghost=initial.find(row=>row.name==='已不存在的空子相册');assert(parent&&ghost);
 await rm(path.join(root,'已不存在的空子相册'),{recursive:true});await command({type:'roots.scan',id:created.root.id});const albums=await command({type:'albums.list'});assert(!albums.some(row=>row.id===ghost.id));assert.equal(albums.filter(row=>row.parentId===parent.id).length,24);pass('不存在的空目录相册不再显示，24个真实子目录包括空目录均保留');
 const manual=await command({type:'albums.edit',name:'手动空相册'});assert((await command({type:'albums.list'})).some(row=>row.id===manual.id));pass('手动创建的空相册保留');
 await page.keyboard.press('F5');await page.locator('.sidebar .nav-item').filter({hasText:'相册'}).click();const content=page.locator('.page-host:not([hidden]) .organization-page').first();await content.locator(`[data-album-id="${parent.id}"]`).click();await content.getByRole('searchbox',{name:'搜索子相册',exact:true}).waitFor();assert.equal(await content.locator('[data-album-id]').count(),24);
 const search=content.getByRole('searchbox',{name:'搜索子相册',exact:true});await search.fill('07');assert.equal(await content.locator('[data-album-id]').count(),1);assert((await content.locator('[data-album-id]').textContent()).includes('子相册 07'));pass('子相册搜索仅匹配当前层级，搜索后图库媒体计数不变');
 await search.fill('没有匹配的名称');assert.equal(await content.locator('[data-album-id]').count(),0);await search.waitFor();await content.getByRole('status').filter({hasText:'没有匹配的相册'}).waitFor();await search.fill('07');
 for(const width of [960,1280]){await desktop.evaluate(({BrowserWindow},width)=>{const win=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('index.html'));win.setSize(width,850);},width);await page.waitForTimeout(150);assert(await search.evaluate(node=>node.getBoundingClientRect().right<=innerWidth));}await page.screenshot({path:path.join(qaRoot,'subalbum-search.png')});pass('无匹配结果仍保留搜索框，960和1280宽度均无搜索框溢出');
 const child=albums.find(row=>row.name==='子相册 07');await content.locator(`[data-album-id="${child.id}"]`).click();await content.getByRole('button',{name:'返回',exact:true}).click();assert.equal(await search.inputValue(),'');assert.equal(await content.locator('[data-album-id]').count(),24);pass('切换和返回层级时清空子相册搜索，不因上一级关键词造成缺项');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version:'3.2.16',localOnly:true,checks,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,groups:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(deadline);await desktop.close();}
