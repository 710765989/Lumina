import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,utimes} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),ffmpeg=require('../packages/core/node_modules/ffmpeg-static');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m4-mobile-duplicates'),checks=[],offsets=[];
const timer=setTimeout(()=>void desktop.close(),180000),pass=name=>{checks.push(name);console.log('PASS '+name);};
async function until(check){const began=Date.now();while(!await check()){if(Date.now()-began>40000)throw Error('等待隔离验收状态超时');await new Promise(resolve=>setTimeout(resolve,80));}}
let phone;
try{
 const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;assert.equal(await desktop.evaluate(({app})=>app.getVersion()),version);
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root,{recursive:true});const jpeg=await sharp({create:{width:240,height:160,channels:3,background:'#789b9b'}}).jpeg().toBuffer();
 for(let i=0;i<123;i++)await writeFile(path.join(root,`still-${i}.jpg`),jpeg);
 for(const directory of ['one','two']){await mkdir(path.join(root,directory));await writeFile(path.join(root,directory,'same.jpg'),jpeg);}
 const identifier=randomUUID(),photoFile=path.join(root,'renamed-photo.jpg'),clipFile=path.join(root,'original-clip.mp4');
 await writeFile(photoFile,Buffer.concat([jpeg,Buffer.from('content.identifier '+identifier)]));
 execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc=size=240x160:rate=12','-t','2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',clipFile],{windowsHide:true,timeout:20000});
 const movie=await readFile(clipFile);await writeFile(path.join(root,'independent.mp4'),movie);await writeFile(clipFile,Buffer.concat([movie,Buffer.from('content.identifier '+identifier)]));
 const now=Date.now()/1000;await utimes(photoFile,now+30,now+30);await utimes(clipFile,now+20,now+20);
 await command({type:'roots.configure',absolutePath:root,label:'重复项验收',autoAlbums:false,hierarchy:false,rules:[]});
 await until(async()=>(await command({type:'media.list',limit:200})).length===128&&!(await command({type:'tasks.list'})).some(row=>['queued','running'].includes(row.status)));
 const rows=await command({type:'media.list',limit:200}),photo=rows.find(row=>row.absolutePath===photoFile),clip=rows.find(row=>row.absolutePath===clipFile);
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const state=await command({type:'lan.start',address:'127.0.0.1',port}),pair=await command({type:'lan.pair',accountId:'local'}),window=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow},url)=>{const win=new BrowserWindow({width:410,height:900,show:true,webPreferences:{nodeIntegration:false,contextIsolation:true}});win.setContentSize(390,844);await win.loadURL(url);},state.url);
 phone=await window;phone.setDefaultTimeout(15000);phone.on('pageerror',error=>errors.push(error.message));
 // Inject overlapping response rows without changing the server's cursor. This
 // reproduces both within-page and cross-page duplicates deterministically.
 let first;
 await phone.route('**/api/media?*',async route=>{const url=new URL(route.request().url()),response=await route.fetch(),body=await response.json();if(!url.searchParams.get('kind')){offsets.push(Number(url.searchParams.get('offset')));first??=body.items[0];body.items=[first,...body.items,body.items[0]].filter(Boolean);}body.items=body.items.flatMap(item=>item.name==='independent.mp4'?[item,...[1,2,3].map(i=>({...item,id:item.id+'-alias-'+i}))]:[item]);await route.fulfill({response,json:body});});
 await phone.getByLabel('配对码',{exact:true}).fill(pair.pairing.code);await phone.getByRole('button',{name:'连接图库',exact:true}).click();
 await phone.locator(`[data-media-id="${photo.id}"] .live-badge`).waitFor();await until(async()=>await phone.locator(`[data-media-id="${clip.id}"]`).count()===0);
 pass('改名实况配对确认后只保留照片卡片，不额外扫描图库');
 for(let i=0;i<8&&await phone.getByRole('button',{name:'更多照片',exact:true}).count();i++){await phone.getByRole('button',{name:'更多照片',exact:true}).click();await until(async()=>await phone.getByRole('button',{name:'更多照片',exact:true}).isEnabled().catch(()=>true));}
 await phone.locator('.load-more').getByText('已显示全部',{exact:false}).waitFor();
 const ids=await phone.locator('.mobile-media').evaluateAll(nodes=>nodes.map(node=>node.dataset.mediaId));assert.equal(ids.length,127);assert.equal(new Set(ids).size,127);assert.deepEqual([...new Set(offsets)],[0,60,120]);assert.equal(await phone.locator('.media-card[aria-label="same.jpg"]').count(),2);assert.equal(await phone.locator('.media-card[aria-label="independent.mp4"]').count(),1);
 pass('三页响应含重复项仍无重复卡片、不跳过媒体，分页偏移为0/60/120，同名独立文件保留');
 for(const view of ['timeline','masonry','list','grid']){await phone.getByLabel('视图切换',{exact:true}).selectOption(view);assert.equal(await phone.locator('.media-card').count(),127);assert.equal(await phone.locator(`[data-media-id="${clip.id}"]`).count(),0);}
 await phone.getByRole('button',{name:'renamed-photo.jpg',exact:true}).click();await phone.locator('.viewer-live video.ready').waitFor();assert((await phone.getByRole('dialog').locator('header').innerText()).includes('127'));await phone.getByRole('button',{name:'关闭',exact:true}).click();pass('四种视图及大图翻页顺序同步合并，实况播放保留');
 await phone.getByRole('button',{name:'视频',exact:true}).click();await until(async()=>await phone.locator('.media-card').count()===2);assert.equal(await phone.locator(`[data-media-id="${clip.id}"]`).count(),1);assert.equal(await phone.locator('.media-card[aria-label="independent.mp4"]').count(),1);pass('单独筛选视频仍可看伴随视频；同一视频四个索引ID只保留一张卡片');
 await phone.getByRole('button',{name:'全部',exact:true}).click();await phone.locator(`[data-media-id="${photo.id}"] .live-badge`).waitFor();await until(async()=>await phone.locator(`[data-media-id="${clip.id}"]`).count()===0);pass('切换筛选重新确认配对，不继承其他搜索范围的合并状态');
 assert.deepEqual(errors,[]);await phone.screenshot({path:path.join(qaRoot,'mobile-duplicates.png')});await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,localOnly:true,realUserDatabaseAccessed:false,checks,errors,offsets},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await (phone??page).screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
