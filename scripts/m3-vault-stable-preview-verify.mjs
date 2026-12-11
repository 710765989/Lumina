import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m3-vault-stable-preview');
const deadline=setTimeout(()=>void desktop.close(),180000),checks=[],metrics={},password='isolated-stable-preview-313';
const pass=name=>{checks.push(name);console.log('PASS '+name);};page.setDefaultTimeout(20000);
async function finish(id){for(let i=0;i<3000;i++){const job=await command({type:'jobs.result',id});if(!job.active&&!['running','queued'].includes(job.status)){assert.equal(job.status,'completed',job.error);return;}await new Promise(resolve=>setTimeout(resolve,10));}throw Error('task timeout');}
async function thumbs(){await page.waitForFunction(()=>{const images=[...document.querySelectorAll('.filmstrip img')];return images.length>4&&images.every(img=>img.complete&&img.naturalWidth>0);});}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'3.2.16');await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);const bytes=await sharp({create:{width:360,height:240,channels:3,background:'#528fba'}}).jpeg().toBuffer();
 for(let i=0;i<100;i++)await writeFile(path.join(root,`photo-${String(i).padStart(3,'0')}.jpg`),i===0?Buffer.concat([bytes,Buffer.alloc(8*1024*1024)]):bytes);
 await command({type:'roots.addAndScan',absolutePath:root});const media=await command({type:'media.list',limit:200});assert.equal(media.length,100);
 for(const item of media)await command({type:'media.thumbnail',id:item.id});
 for(let i=0;;i++){try{await command({type:'security.setup',username:'admin',password});break;}catch(error){if(i>200||!String(error).includes('任务结束'))throw error;await page.waitForTimeout(25);}}
 const prepared=await command({type:'vault.prepare',password});await command({type:'vault.confirm',recoveryCode:prepared.recoveryCode});
 const first=media.find(item=>item.absolutePath.endsWith('photo-000.jpg'));await finish((await command({type:'vault.import',mediaIds:[first.id],confirm:true})).id);
 await page.evaluate(()=>window.dispatchEvent(new Event('lumina-security-refresh')));await page.getByRole('button',{name:'账号管理',exact:true}).first().click();await page.getByRole('button',{name:'打开保险库',exact:true}).click();
 const vault=page.getByRole('dialog',{name:'加密保险库',exact:true});const card=vault.locator('.vault-item').filter({hasText:'photo-000.jpg'});await card.locator('img').waitFor();await page.waitForFunction(()=>document.querySelector('.vault-item img')?.naturalWidth>0);
 await card.locator('.vault-thumbnail').click();await vault.locator('.vault-preview-stage img').waitFor();await page.waitForFunction(()=>document.querySelector('.vault-preview-stage img')?.naturalWidth>0);
 await page.evaluate(()=>{window.stableCard=document.querySelector('.vault-item');window.stableThumb=window.stableCard.querySelector('img');window.stablePreview=document.querySelector('.vault-preview-stage img');window.stableRemovals=0;window.stableObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.removedNodes)if(node===window.stableCard||node.contains?.(window.stableCard)||node===window.stableThumb||node.contains?.(window.stableThumb)||node===window.stablePreview||node.contains?.(window.stablePreview))window.stableRemovals++;});window.stableObserver.observe(document.body,{childList:true,subtree:true});});
 const began=Date.now(),job=await command({type:'vault.import',mediaIds:media.filter(row=>row.id!==first.id).slice(0,16).map(row=>row.id),confirm:true});await finish(job.id);metrics.import16Ms=Date.now()-began;
 await page.waitForFunction(()=>document.querySelectorAll('.vault-item').length===17);assert.deepEqual(await page.evaluate(()=>({removed:window.stableRemovals,card:window.stableCard.isConnected,thumb:window.stableThumb.isConnected,preview:window.stablePreview.isConnected})),{removed:0,card:true,thumb:true,preview:true});
 await page.screenshot({path:path.join(qaRoot,'stable-encryption.png')});pass('连续加密16项时，已有卡片、缩略图与打开的加密预览保持同一DOM节点，无整页清空闪烁');
 const item=(await command({type:'vault.items',limit:50,offset:0})).items.find(row=>row.name==='photo-000.jpg');const result=await page.evaluate(async id=>{const response=await fetch(`lumina-media://vault/${id}`);return {status:response.status,length:(await response.arrayBuffer()).byteLength};},item.id);assert.equal(result.status,200);assert.equal(result.length,bytes.length+8*1024*1024);pass('大于8MiB的加密原图可完整流式读取，未被其他移入任务打断');
 await page.evaluate(()=>window.stableObserver.disconnect());await finish((await command({type:'vault.restore',ids:[item.id],confirm:true})).id);await vault.locator('.vault-preview').waitFor({state:'detached'});assert((await readFile(first.absolutePath)).equals(Buffer.concat([bytes,Buffer.alloc(8*1024*1024)])));pass('还原当前预览时仅关闭该项，原始字节完整恢复');
 await vault.getByRole('button',{name:'锁定保险库',exact:true}).click();await vault.locator('.vault-item').waitFor({state:'detached'});assert.equal(await page.evaluate(async id=>{try{return (await fetch(`lumina-media://vault/${id}`)).status;}catch{return 404;}},item.id),404);pass('实际锁定仍清空所有加密卡片和预览，旧地址不能继续读取');
 await vault.getByRole('button',{name:'关闭',exact:true}).click();await page.locator('.sidebar .nav-item').filter({hasText:'图库'}).click();
 // Count request durations, without bypassing the real authorization handler.
 await desktop.evaluate(({ipcMain})=>{const original=ipcMain._invokeHandlers.get('lumina:command');globalThis.filmQueries=[];ipcMain.removeHandler('lumina:command');ipcMain.handle('lumina:command',async(event,input)=>{const began=performance.now(),value=await original(event,input);if(['media.playlist','media.playbackItems'].includes(input.type))globalThis.filmQueries.push({type:input.type,ms:performance.now()-began});return value;});});
 const tile=page.locator('[data-media-id]:visible').first(),filmId=await tile.getAttribute('data-media-id');await tile.dblclick();await thumbs();
 const strip=page.locator('.filmstrip');await strip.evaluate(node=>node.scrollLeft=2700);await thumbs();
 const beforeTasks=(await command({type:'tasks.list',limit:200})).filter(row=>row.kind==='thumbnail').map(row=>({id:row.id,total:row.total,processed:row.processed}));
 const pathInfo=await command({type:'media.thumbnail',id:filmId}),stamp=(await stat(pathInfo.cachePath)).mtimeMs;await page.locator('.viewer-head').getByRole('button',{name:'关闭',exact:true}).click();
 const reopen=Date.now();await tile.dblclick();await thumbs();metrics.warmFilmstripMs=Date.now()-reopen;await strip.evaluate(node=>node.scrollLeft=2700);await thumbs();
 assert.equal((await stat(pathInfo.cachePath)).mtimeMs,stamp);const afterTasks=(await command({type:'tasks.list',limit:200})).filter(row=>row.kind==='thumbnail').map(row=>({id:row.id,total:row.total,processed:row.processed}));assert.deepEqual(afterTasks,beforeTasks);metrics.queries=await desktop.evaluate(()=>globalThis.filmQueries);
 await page.screenshot({path:path.join(qaRoot,'warm-filmstrip.png')});pass('关闭重开并滚动胶片条后，预览正常，已有缩略图未重新生成、未新增缩略图任务');
 await page.locator('.viewer-head').getByRole('button',{name:'关闭',exact:true}).click();await command({type:'media.hide',id:filmId});const playlist=await command({type:'media.playlist',source:{scope:'library',query:''}});assert(!playlist.includes(filmId));pass('温缓存仍随隐藏操作失效，不返回刚隐藏的媒体');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version:'3.2.16',localOnly:true,checks,metrics,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,groups:checks.length,metrics}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(deadline);await desktop.close().catch(()=>{});}
