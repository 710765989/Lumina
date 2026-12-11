import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,utimes} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m3-album-reveal');
const checks=[],timer=setTimeout(()=>void desktop.close(),180000),host=()=>page.locator('.page-host:not([hidden])');
page.setDefaultTimeout(15000);
const pass=name=>{checks.push(name);console.log('PASS '+name);};
async function until(check){const began=Date.now();while(!await check()){if(Date.now()-began>30000)throw Error('等待相册定位状态超时');await new Promise(resolve=>setTimeout(resolve,50));}}
const nav=name=>page.locator('.sidebar .nav-item').filter({hasText:name}).click();
async function revealFromLibrary(id){await nav('图库');const card=page.locator(`.library-content [data-media-id="${id}"]`);await card.click({button:'right'});await page.locator('.context-menu').getByRole('button',{name:'在相册中查看',exact:true}).click();}
async function located(id){await until(()=>page.evaluate(id=>{const card=document.querySelector(`.page-host:not([hidden]) [data-media-id="${id}"]`),viewport=card?.closest('.grouped-media-scroll');if(!card||!viewport||!card.classList.contains('selected'))return false;const c=card.getBoundingClientRect(),v=viewport.getBoundingClientRect();return c.top>=v.top-1&&c.bottom<=v.bottom+1&&c.left>=v.left-1&&c.right<=v.right+1&&document.activeElement===card;},id));}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),version);
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(win=>win.getTitle().includes('Lumina')).setContentSize(1440,1000));
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 await page.evaluate(()=>localStorage.setItem('lumina.albums.view',JSON.stringify({view:'immersive',sortBy:'name',sort:'asc',size:165})));
 const root=path.join(qaRoot,'photos');await mkdir(root);const bytes=await sharp({create:{width:100,height:80,channels:3,background:'#54a6c5'}}).jpeg().toBuffer();
 for(let i=0;i<242;i++){const file=path.join(root,`photo-${String(i).padStart(3,'0')}.jpg`);await writeFile(file,bytes);await utimes(file,new Date(1760000000000+i*1000),new Date(1760000000000+i*1000));}
 await command({type:'roots.addAndScan',absolutePath:root});
 await until(async()=>(await command({type:'media.list',limit:1000})).length===242&&!(await command({type:'tasks.list'})).some(task=>['queued','running'].includes(task.status)));
 const rows=await command({type:'media.list',limit:1000,sortBy:'name',sort:'asc'}),target=rows.find(row=>row.absolutePath.endsWith('photo-241.jpg')),multi=rows.find(row=>row.absolutePath.endsWith('photo-240.jpg'));
 assert(target&&multi);
 const parent=await command({type:'albums.folder',name:'旅行'}),middle=await command({type:'albums.folder',name:'2026',parentId:parent.id}),album=await command({type:'albums.edit',name:'照片',parentId:middle.id}),other=await command({type:'albums.edit',name:'照片'});
 await command({type:'albums.addMedia',id:album.id,mediaIds:rows.map(row=>row.id)});await command({type:'albums.addMedia',id:other.id,mediaIds:[multi.id]});
 assert.equal((await command({type:'albums.media',id:album.id,sortBy:'name',sort:'asc',limit:1000})).findIndex(row=>row.id===target.id),241);
 await nav('相册');await host().locator(`[data-album-id="${parent.id}"]`).waitFor();
 await desktop.evaluate(({ipcMain})=>{const original=ipcMain._invokeHandlers.get('lumina:command');globalThis.__albumPages=[];ipcMain.removeHandler('lumina:command');ipcMain.handle('lumina:command',async(event,input)=>{if(['albums.media','albums.reveal','media.albums','media.details'].includes(input.type))globalThis.__albumPages.push({type:input.type,id:input.id,offset:input.offset??0});return original(event,input);});});
 await revealFromLibrary(target.id);await located(target.id);
 assert.equal(await host().locator('.album-page-heading h2').innerText(),'照片');assert.equal(await host().getByRole('navigation',{name:'相册路径',exact:true}).getAttribute('title'),'旅行 / 2026 / 照片');
 const reads=await desktop.evaluate(()=>globalThis.__albumPages);assert.equal(reads.filter(row=>row.type==='albums.reveal'&&row.id===album.id).length,1);assert.equal(reads.some(row=>row.type==='media.details'),false);assert.equal(reads.some(row=>row.type==='albums.media'&&row.id===album.id),false);
 await page.screenshot({path:path.join(qaRoot,'nested-paged-reveal.png')});pass('右键直接进入三级相册，只读取目标附近窗口，将第242张照片滚动到可见位置、聚焦并选中');
 await page.waitForTimeout(350);await located(target.id);pass('搜索初始化和数量统计完成后仍保持目标照片，不退回第一页');
 for(const view of ['time','masonry','list','immersive']){
  await host().getByLabel('视图切换',{exact:true}).selectOption(view);await revealFromLibrary(target.id);await located(target.id);
 }
 pass('默认、时间、瀑布和列表四种视图均能定位目标');
 const same=host().locator(`[data-media-id="${target.id}"]`);await same.click({button:'right'});await page.locator('.context-menu').getByRole('button',{name:'在相册中查看',exact:true}).click();await located(target.id);pass('已经位于目标相册时再次执行仍能正确定位，不回到相册首页');
 const search=host().getByLabel('搜索当前媒体',{exact:true});await search.fill('photo-000');await search.press('Escape');await host().locator('.collection-result-summary').filter({hasText:'1项'}).waitFor();
 await revealFromLibrary(target.id);await located(target.id);assert.equal(await host().getByLabel('搜索当前媒体',{exact:true}).inputValue(),'');pass('目标相册原有搜索不再阻挡定位，搜索框与实际筛选同时清空');
 await revealFromLibrary(multi.id);const picker=page.getByRole('dialog',{name:'选择相册',exact:true});await picker.waitFor();assert.equal(await picker.locator('.album-picker-item').count(),2);await picker.locator('.album-picker-item').filter({hasText:'旅行 / 2026 / 照片'}).click();await located(multi.id);pass('同名多相册显示完整路径，选择后保留目标照片并进入所选层级');
 await host().getByRole('navigation',{name:'相册路径',exact:true}).getByRole('button',{name:'2026',exact:true}).click();await host().locator(`[data-album-id="${album.id}"]`).waitFor();assert.equal(await host().locator('.album-page-heading h2').innerText(),'2026');pass('定位后的父级路径可直接返回对应层级');
 await command({type:'security.setup',username:'admin',displayName:'管理员',password:'password-123'});const member=await command({type:'security.create',username:'member',displayName:'成员',password:'password-123',albumAccessMode:'selected'}),account=(await command({type:'security.accounts'})).items.find(row=>row.id===member.id);
 await command({type:'security.update',id:member.id,enabled:true,role:'member',displayName:'成员',permissions:account.permissions,albumAccessMode:'selected',albumRules:[{albumId:album.id,view:true,export:false}]});
 await page.getByRole('button',{name:'账号管理',exact:true}).first().click();await page.getByRole('button',{name:'退出登录',exact:true}).click();await page.locator('.auth-card').getByLabel('账号名',{exact:true}).fill('member');await page.locator('.auth-card').getByLabel('密码',{exact:true}).fill('password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await page.locator('.app-header').waitFor();
 await revealFromLibrary(target.id);await located(target.id);assert.equal(await host().getByRole('navigation',{name:'相册路径',exact:true}).getAttribute('title'),'旅行 / 2026 / 照片');assert.equal((await command({type:'albums.list'})).some(row=>row.id===other.id),false);pass('只获子相册授权的普通账号能按层级定位，未授权同名相册不泄露');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,checks,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,groups:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
