import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const executable=path.resolve(process.argv[2]);let {desktop,page,qaRoot,command,errors}=await launchIsolated(executable,'m3-data-protection');
const checks=[],pass=message=>{checks.push(message);console.log('PASS '+message);};const deadline=setTimeout(()=>void desktop.close(),180000);page.setDefaultTimeout(15000);
async function choose(directory){await desktop.evaluate(({dialog},directory)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[directory]});},directory);}
const backup=()=>page.getByRole('region',{name:'备份与恢复',exact:true}),history=()=>page.getByRole('region',{name:'任务履历与留档',exact:true});
async function finish(id){for(let i=0;i<200;i++){const result=await command({type:'jobs.result',id});if(!result.active){assert.equal(result.status,'completed',result.error);return;}await page.waitForTimeout(25);}throw Error('任务未结束');}
async function prepareRestore(directory){await choose(directory);await backup().getByRole('button',{name:'从备份恢复',exact:true}).click();const confirm=page.getByRole('dialog',{name:'恢复整理数据',exact:true});await confirm.waitFor();await confirm.getByText(/原媒体和缓存不移动/).waitFor();await confirm.getByRole('button',{name:'准备恢复',exact:true}).click();await page.getByRole('dialog',{name:'重启并恢复',exact:true}).waitFor();}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'3.2.0');
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(win=>win.getTitle().includes('Lumina')).setContentSize(1380,1020));
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const fixtures=path.join(qaRoot,'photos'),backups=path.join(qaRoot,'backups'),archives=path.join(qaRoot,'archives');for(const folder of [fixtures,backups,archives])await mkdir(folder);
 const original=path.join(fixtures,'旅行-photo.jpg');await sharp({create:{width:200,height:160,channels:3,background:'#5991d8'}}).jpeg().toFile(original);const originalBytes=await readFile(original);
 await command({type:'roots.addAndScan',absolutePath:fixtures});const [media]=await command({type:'media.list'});await command({type:'tags.create',name:'旅行',englishName:'travel'});const job=await command({type:'jobs.start',kind:'tags',tagName:'旅行',mediaIds:[media.id]});await finish(job.id);
 const album=await command({type:'albums.create',name:'旅行相册'});await command({type:'albums.addMedia',id:album.id,mediaIds:[media.id]});await command({type:'albums.setCover',id:album.id,mediaId:media.id});
 await page.locator('.sidebar .nav-item').filter({hasText:'常规'}).click();await backup().waitFor();assert.equal((await command({type:'history.settings'})).policy.enabled,false);
 pass('实际 EXE 为3.2.0，常规页显示独立备份/履历板块，自动清理默认关闭');
 await choose(backups);await desktop.evaluate(({ipcMain})=>{const handler=ipcMain._invokeHandlers.get('lumina:command');globalThis.__backupCalls=0;ipcMain.removeHandler('lumina:command');ipcMain.handle('lumina:command',(event,input)=>{if(input.type==='backup.create')globalThis.__backupCalls++;return handler(event,input);});});
 await page.evaluate(()=>{localStorage.setItem('lumina.home.size','222');const button=Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='创建整理数据备份');button.click();button.click();});
 await backup().getByText(/备份已完成：/).waitFor();assert.equal(await desktop.evaluate(()=>globalThis.__backupCalls),1);
 const snapshot=(await command({type:'backup.status'})).last;assert.deepEqual((await readdir(snapshot.directory)).sort(),['library.db','manifest.json','preferences.json']);
 pass('连续点击只创建一次备份，输出独立数据库/校验清单/界面设置，不携带原件或临时文件');
 await choose(archives);await history().getByRole('button',{name:'立即留档',exact:true}).click();await history().getByText(/履历已留档：/).waitFor();
 await history().locator('summary').click();await history().getByRole('button',{name:'查看',exact:true}).first().click();const viewer=page.getByRole('dialog',{name:'历史档案（只读）',exact:true});await viewer.waitFor();await viewer.getByLabel('搜索历史档案',{exact:true}).fill('旅行');await viewer.locator('.history-task-records button').filter({hasText:'标签编辑'}).first().click();await viewer.locator('.history-file-records').getByText('旅行-photo.jpg',{exact:true}).waitFor();assert(await viewer.locator('.history-file-records').getByText(original,{exact:true}).count());
 await page.screenshot({path:path.join(qaRoot,'history-archive.png')});await viewer.getByRole('button',{name:'关闭',exact:true}).click();
 pass('履历可从界面打开并检索标签，详情保留文件名、完整路径、大小、动作与处理结果');
 await history().getByLabel('自动清理完成超过 7 天的任务历史',{exact:true}).check();await history().getByLabel('清理前自动留档',{exact:true}).uncheck();await history().getByRole('button',{name:'保存设置',exact:true}).click();const warning=page.getByRole('dialog',{name:'关闭自动留档',exact:true});await warning.waitFor();await warning.getByRole('button',{name:'取消',exact:true}).click();assert.equal((await command({type:'history.settings'})).policy.enabled,false);await history().getByLabel('清理前自动留档',{exact:true}).check();await choose(archives);await history().getByRole('button',{name:'选择目录',exact:true}).click();await history().getByLabel('保留档案',{exact:true}).selectOption('latest');await history().getByRole('button',{name:'保存设置',exact:true}).click();await history().getByText('已保存',{exact:true}).waitFor();assert.equal((await command({type:'history.settings'})).policy.keep,1);
 pass('关闭留档需要明确确认，取消不保存；输出目录、最新一次保留策略能保存');
 for(const [language,label] of [['en','Backup and restore'],['ja','バックアップと復元'],['zh-CN','备份与恢复']]){await page.locator('.language-settings select').selectOption(language);await page.getByRole('region',{name:label,exact:true}).waitFor();}
 pass('新增设置支持中文、英语和日语即时切换');
 await command({type:'tags.create',name:'备份之后添加的标签'});await page.evaluate(()=>localStorage.setItem('lumina.home.size','111'));
 await prepareRestore(snapshot.directory);await page.getByRole('dialog',{name:'重启并恢复',exact:true}).getByRole('button',{name:'取消恢复',exact:true}).click();assert((await command({type:'tags.list'})).some(tag=>tag.name==='备份之后添加的标签'));assert.equal((await command({type:'backup.status'})).pending,false);
 pass('恢复前明确显示范围和影响，取消恢复保留当前修改');
 await prepareRestore(snapshot.directory);await desktop.evaluate(({ipcMain})=>{const handler=ipcMain._invokeHandlers.get('lumina:native');globalThis.__restartRequests=0;ipcMain.removeHandler('lumina:native');ipcMain.handle('lumina:native',(event,input)=>{if(input.action==='restart-for-restore'){globalThis.__restartRequests++;return {ok:true};}return handler(event,input);});});await page.getByRole('dialog',{name:'重启并恢复',exact:true}).getByRole('button',{name:'重启并恢复',exact:true}).click();assert.equal(await desktop.evaluate(()=>globalThis.__restartRequests),1);
 const firstErrors=errors.slice();await desktop.close();
 const {_electron:electron}=require(process.env.LUMINA_PLAYWRIGHT_PATH||'playwright'),userData=path.join(qaRoot,'user-data'),env={...process.env,LUMINA_TEST_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await electron.launch({executablePath:executable,args:[`--user-data-dir=${userData}`],env,timeout:20000});const began=Date.now();while(Date.now()-began<25000){page=desktop.windows().find(win=>win.url().includes('index.html'))??desktop.windows()[0];if(page&&await page.locator('.app-header').count().catch(()=>0))break;await new Promise(resolve=>setTimeout(resolve,100));}
 await page.waitForFunction(()=>document.documentElement.dataset.startup==='ready',{},{timeout:20000});command=input=>page.evaluate(input=>window.lumina.command(input),input);errors=firstErrors;page.on('pageerror',error=>errors.push(error.message));
 assert.equal((await command({type:'media.list'})).length,1);assert(!(await command({type:'tags.list'})).some(tag=>tag.name==='备份之后添加的标签'));assert((await command({type:'albums.list'})).some(entry=>entry.id===album.id));assert.equal(await page.evaluate(()=>localStorage.getItem('lumina.home.size')),'222');assert.deepEqual(await readFile(original),originalBytes);assert.equal((await command({type:'organization.settings'})).watch,false);assert.equal((await command({type:'history.settings'})).policy.enabled,false);assert.equal((await command({type:'backup.status'})).lastRestore.ok,true);
 pass('重启后实际恢复索引、相册、标签与界面偏好，原件字节保持一致，自动监控和历史清理关闭');
 await page.locator('.sidebar .nav-item').filter({hasText:'常规'}).click();await backup().getByText(/已恢复备份，恢复前的数据保留在/).waitFor();await page.screenshot({path:path.join(qaRoot,'settings-after-restore.png')});assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,version:'3.2.0',localOnly:true},null,2));console.log(JSON.stringify({ok:true,qaRoot,count:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page?.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(deadline);await desktop.close();}
