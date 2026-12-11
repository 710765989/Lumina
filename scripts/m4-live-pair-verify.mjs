import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),ffmpeg=require('../packages/core/node_modules/ffmpeg-static');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m4-live-pair'),checks=[];
const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version,timer=setTimeout(()=>void desktop.close(),120000),pass=name=>{checks.push(name);console.log('PASS '+name);};
async function until(check){const began=Date.now();while(!await check()){if(Date.now()-began>30000)throw Error('等待实况验收状态超时');await new Promise(resolve=>setTimeout(resolve,80));}}
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});await page.locator('.sidebar .nav-item').filter({hasText:'常规'}).click();
 const root=path.join(qaRoot,'photos');await mkdir(root);const photo=await sharp({create:{width:320,height:240,channels:3,background:'#578cae'}}).jpeg().toBuffer();
 execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc=size=160x120:rate=12','-t','1.5','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',path.join(root,'ordinary.mp4')],{windowsHide:true,timeout:20000});
 const movie=await readFile(path.join(root,'ordinary.mp4')),marker=Buffer.from(' content.identifier 12345678-1234-1234-1234-123456789abc');
 await writeFile(path.join(root,'ordinary.jpg'),photo);await writeFile(path.join(root,'pair.jpg'),Buffer.concat([photo,marker]));await writeFile(path.join(root,'pair.mp4'),Buffer.concat([movie,marker]));await writeFile(path.join(root,'android.jpg'),Buffer.concat([photo,Buffer.from(`MicroVideoOffset="${movie.length}"`),movie]));
 await command({type:'roots.addAndScan',absolutePath:root});const media=await command({type:'media.list',limit:20}),paired=media.find(item=>item.absolutePath.endsWith('pair.jpg')),clip=media.find(item=>item.absolutePath.endsWith('pair.mp4')),ordinary=media.find(item=>item.absolutePath.endsWith('ordinary.jpg')),independent=media.find(item=>item.absolutePath.endsWith('ordinary.mp4'));assert.equal(media.length,5);
 const playlist={type:'media.playlist',source:{scope:'library',query:''}};assert.equal((await command(playlist)).length,5);assert.equal(await command({type:'media.livePhoto',id:ordinary.id}),null);assert.deepEqual(await command({type:'media.livePhotoBundle',id:ordinary.id}),[ordinary.id]);pass('同名普通照片和短视频不误配，也不合并删除范围');
 assert.equal((await command({type:'media.livePhoto',id:paired.id})).videoId,clip.id);assert.deepEqual(await command({type:'media.livePhotoBundle',id:paired.id}),[paired.id,clip.id]);const ids=await command(playlist);assert.equal(ids.length,4);assert(ids.includes(independent.id));assert(!ids.includes(clip.id));pass('可靠标识匹配的实况仍成对识别，已缓存播放列表即时更新');
 for(const item of media)await command({type:'media.thumbnail',id:item.id});await page.reload();await page.locator('.app-header').waitFor();
 await until(async()=>await page.locator('.media-card:visible').count()===4);assert.equal(await page.locator(`[data-media-id="${independent.id}"]`).count(),1);assert.equal(await page.locator(`[data-media-id="${ordinary.id}"] [data-live="true"]`).count(),0);await page.screenshot({path:path.join(qaRoot,'desktop-independent-live.png')});pass('桌面图库只合并真实配对，同名独立视频保持可见，普通照片无实况标识');
 await page.locator(`[data-media-id="${paired.id}"]`).dblclick();const viewer=page.getByRole('dialog',{name:'媒体查看器',exact:true});await viewer.waitFor();await until(async()=>await viewer.locator('.filmstrip-canvas>button[data-film-index]').count()===4);assert.equal(await viewer.locator('.filmstrip').getByRole('button',{name:'ordinary.mp4',exact:true}).count(),1);assert.equal(await viewer.locator('.filmstrip').getByRole('button',{name:'pair.mp4',exact:true}).count(),0);await page.screenshot({path:path.join(qaRoot,'desktop-live-filmstrip.png')});pass('胶片条保留独立视频，实况片段只随照片显示');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,localOnly:true,realUserDatabaseAccessed:false,checks,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
