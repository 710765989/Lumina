import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),{desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m3-progress-performance');
const deadline=setTimeout(()=>void desktop.close(),120000),checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);};
try{
 const version=await desktop.evaluate(({app})=>app.getVersion()),optimized=version==='3.2.4'||version==='3.2.16';await command({...await command({type:'organization.settings'}),type:'organization.configure',watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);const bytes=await sharp({create:{width:180,height:120,channels:3,background:'#72a4df'}}).jpeg().toBuffer();for(let i=0;i<220;i++)await writeFile(path.join(root,`photo-${String(i).padStart(3,'0')}.jpg`),bytes);
 await command({type:'roots.addAndScan',absolutePath:root});await page.waitForFunction(()=>document.querySelectorAll('.library-content [data-media-id]').length>0);await page.waitForTimeout(1800);
 const first=(await command({type:'media.list',limit:1}))[0],tag=await command({type:'tags.create',name:'性能验收标签'});await page.waitForTimeout(800);
 await desktop.evaluate(({ipcMain})=>{const handler=ipcMain._invokeHandlers.get('lumina:command');globalThis.requestCounts={};ipcMain.removeHandler('lumina:command');ipcMain.handle('lumina:command',async(event,input)=>{globalThis.requestCounts[input.type]=(globalThis.requestCounts[input.type]??0)+1;return handler(event,input);});});
 const progress={contentChanged:false,preferencesChanged:false,resultsChanged:false};
 for(let i=0;i<12;i++){await desktop.evaluate(({BrowserWindow},change)=>{for(const window of BrowserWindow.getAllWindows())window.webContents.send('lumina:library-changed',change);},progress);await page.waitForTimeout(250);}await page.waitForTimeout(850);
 const progressReads=await desktop.evaluate(()=>globalThis.requestCounts),expensive=['media.list','media.search','albums.list','tags.list','media.timeline','media.filteredStats','media.cardTags','media.formats'];
 if(optimized)for(const name of expensive)assert.equal(progressReads[name]??0,0,name+' reloaded on progress');else assert((progressReads['media.list']??0)>0);assert((progressReads['tasks.list']??0)>0);pass('任务进度通知仍刷新任务状态，记录图库及标签重复请求数量');
 if(optimized){
  await command({type:'media.addTag',id:first.id,tagName:tag.name});await page.waitForTimeout(1000);const afterContent=await desktop.evaluate(()=>globalThis.requestCounts);assert((afterContent['media.list']??0)>0);assert((afterContent['tags.list']??0)>0);assert((afterContent['media.cardTags']??0)>0);pass('真实标签变更通过核心通知刷新媒体和标签，避免使用过期结果');
  const before=afterContent['tags.searchPreferences']??0;await command({type:'tags.configureSearch',order:'name'});await page.waitForTimeout(850);assert((await desktop.evaluate(()=>globalThis.requestCounts))['tags.searchPreferences']>before);pass('设置变更仍读取新偏好');
  const legacyBefore=(await desktop.evaluate(()=>globalThis.requestCounts))['media.list']??0;await desktop.evaluate(({BrowserWindow})=>{for(const window of BrowserWindow.getAllWindows())window.webContents.send('lumina:library-changed');});await page.waitForTimeout(900);assert((await desktop.evaluate(()=>globalThis.requestCounts))['media.list']>legacyBefore);pass('缺少分类的旧通知保守地执行完整刷新');
  await page.screenshot({path:path.join(qaRoot,'progress-gallery.png')});
  await page.locator('.sidebar .nav-item').filter({hasText:'重复检测'}).click();await page.waitForTimeout(600);await desktop.evaluate(()=>{globalThis.requestCounts={};});
  const job=await command({type:'jobs.start',kind:'duplicates'});let finished=false;for(let i=0;i<1000;i++){const task=await command({type:'jobs.result',id:job.id});if(!task.active&&task.status==='completed'){finished=true;break;}if(!task.active&&task.status==='failed')throw Error(task.error);await page.waitForTimeout(10);}assert(finished);await page.locator('.duplicate-group-head').first().waitFor();await page.waitForTimeout(700);
  const resultReads=await desktop.evaluate(()=>globalThis.requestCounts);assert((resultReads['duplicates.list']??0)>0);assert.equal(resultReads['media.list']??0,0);assert.equal(resultReads['albums.list']??0,0);pass('真实重复检测完成后自动显示结果，哈希记账不重载图库或相册');

 }
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,localOnly:true,checks,progressReads,expensiveReads:expensive.reduce((sum,name)=>sum+(progressReads[name]??0),0),errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,version,progressReads,groups:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(deadline);await desktop.close();}
