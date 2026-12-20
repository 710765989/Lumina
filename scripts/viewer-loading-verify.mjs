import {createRequire} from 'node:module';
import {copyFile,mkdir,writeFile,utimes} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const ffmpeg=require('../apps/desktop/node_modules/ffmpeg-static');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'viewer-loading',{launchTimeout:60000});
const checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);};
page.setDefaultTimeout(18000);
const viewer=page.getByRole('dialog',{name:'媒体查看器'});
const filmstrip=viewer.locator('.filmstrip');
const title=viewer.locator('.viewer-head>strong');
try{
 console.log(qaRoot);
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const folder=path.join(qaRoot,'photos');await mkdir(folder);
 const jpeg=await sharp({create:{width:1200,height:800,channels:3,background:'#4778b5'}}).jpeg().toBuffer();
 const names=Array.from({length:15},(_,i)=>'photo-'+String(i).padStart(2,'0')+'.jpg');
 for(let i=0;i<names.length;i++){
  const file=path.join(folder,names[i]);await writeFile(file,jpeg);
  const date=new Date(Date.now()-i*60000);await utimes(file,date,date);
 }
 const video=path.join(folder,'normal.mp4');
 execFileSync(ffmpeg,['-y','-v','error','-f','lavfi','-i','testsrc2=s=192x108:r=20:d=3','-c:v','libx264','-pix_fmt','yuv420p',video],{windowsHide:true,timeout:20000});
 const invalid=path.join(folder,'invalid.mp4');
 await copyFile(video,invalid);
 const poster=path.join(qaRoot,'proxy-thumbnail.jpg'),large=path.join(qaRoot,'proxy-preview.jpg');
 await sharp(jpeg).resize({width:360}).jpeg().toFile(poster);await writeFile(large,jpeg);
 await command({type:'roots.addAndScan',absolutePath:folder});
 const media=await command({type:'media.list'});
 const ids=Object.fromEntries(media.map(row=>[path.basename(row.absolutePath),row.id]));
 assert(ids[names[0]]&&ids[names[1]]&&ids['normal.mp4']&&ids['invalid.mp4']);
 const thumbs=await command({type:'media.thumbnail',id:ids[names[0]]});
 assert.equal((await command({type:'media.thumbnail',id:ids[names[0]],cachedOnly:true})).cachePath,thumbs.cachePath);
 await desktop.evaluate(({protocol,ipcMain,net},args)=>{
  const {photoID,videoID,invalidID,thumbURL,previewURL,videoURL}=args;
  const release={};
  const pending={};
  for(const key of ['playlist','photo','video'])pending[key]=new Promise(resolve=>{release[key]=resolve;});
  globalThis.__viewerRelease=release;
  protocol.unhandle('lumina-media');
  protocol.handle('lumina-media',async request=>{
   const url=new URL(request.url),id=decodeURIComponent(url.pathname.slice(1));
   if(url.hostname==='thumbnail')return net.fetch(thumbURL);
   if(url.hostname==='preview'){
    if(id===photoID)await pending.photo;
    return net.fetch(previewURL);
   }
   if(url.hostname==='original'&&id===videoID){
    await pending.video;
    return net.fetch(videoURL);
   }
   if(url.hostname==='original'&&id===invalidID)return new Response('invalid',{headers:{'content-type':'video/mp4'}});
   return new Response(null,{status:404});
  });
  const handle=ipcMain._invokeHandlers.get('lumina:command');
  ipcMain.removeHandler('lumina:command');
  ipcMain.handle('lumina:command',async(event,input)=>{
   if(input?.type==='media.playlist')await pending.playlist;
   return handle(event,input);
  });
 },{photoID:ids[names[0]],videoID:ids['normal.mp4'],invalidID:ids['invalid.mp4'],
  thumbURL:pathToFileURL(poster).href,previewURL:pathToFileURL(large).href,videoURL:pathToFileURL(video).href});
 await page.reload();
 const card=name=>page.locator('.library-content [data-media-id="'+ids[name]+'"]').first();
 const release=key=>desktop.evaluate((_,name)=>globalThis.__viewerRelease[name](),key);
 await card(names[0]).locator('img').waitFor();
 const src=await card(names[0]).locator('img').first().getAttribute('src');
 await card(names[0]).dblclick();
 const placeholder=viewer.locator('.viewer-photo-placeholder');
 await placeholder.waitFor();
 await page.waitForFunction(()=>{const img=document.querySelector('.viewer-photo-placeholder');return img?.complete&&img.naturalWidth===360;});
 assert.equal(await placeholder.getAttribute('src'),src);
 assert.equal(await viewer.locator('.viewer-photo.ready').count(),0);
 const firstThumb=filmstrip.getByRole('button',{name:names[0],exact:true});
 await firstThumb.locator('img').waitFor();
 assert.equal(await firstThumb.locator('img').getAttribute('src'),src);
 await filmstrip.getByRole('button',{name:names[1],exact:true}).locator('img').waitFor();
 await viewer.getByText('正在读取完整播放列表…',{exact:true}).waitFor();
 await page.screenshot({path:path.join(qaRoot,'thumbnail-first.png')});
 await release('photo');
 await viewer.locator('.viewer-photo.ready').waitFor();
 assert.equal(await viewer.locator('.viewer-photo.ready').evaluate(img=>img.naturalWidth),1200);
 await placeholder.waitFor({state:'detached'});
 pass('大图和全量排序受阻时，当前图片和附近胶片先复用图库缩略图，大图就绪后替换');
 await filmstrip.getByRole('button',{name:names[1],exact:true}).click();
 await title.filter({hasText:names[1]}).waitFor();
 await release('playlist');
 await viewer.getByText('正在读取完整播放列表…',{exact:true}).waitFor({state:'hidden'});
 const selected=filmstrip.locator('button[aria-current="true"]');
 assert.equal(await selected.getAttribute('aria-label'),names[1]);
 await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
 await card(names[1]).dblclick();
 await viewer.locator('.viewer-photo.ready').waitFor();
 assert.equal(await filmstrip.getByRole('button',{name:names[1],exact:true}).locator('img').count(),1);
 await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
 pass('完整顺序返回前即可切换当前页照片，完整顺序返回后保持所选照片，关闭再开仍有胶片');

 await card('normal.mp4').dblclick();
 await viewer.getByText('视频仍在加载，请稍候…',{exact:true}).waitFor({timeout:12000});
 assert.equal(await viewer.locator('.viewer-player-choices').count(),0);
 assert.equal(await viewer.locator('.viewer-error').count(),0);
 await release('video');
 await page.waitForFunction(()=>document.querySelector('.viewer-video')?.videoWidth>0&&document.querySelector('.viewer-video')?.readyState>=2);
 await viewer.locator('.viewer-loading').waitFor({state:'hidden'});
 assert.equal(await viewer.locator('.viewer-player-choices').count(),0);
 await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});
 pass('可正常播放的 MP4 超过 8 秒只显示加载状态，首帧就绪后正常播放');

 await card('invalid.mp4').dblclick();
 const failure=viewer.getByRole('alert');
 await failure.getByText('此视频无法直接播放',{exact:true}).waitFor();
 for(const option of ['使用默认播放器','生成兼容视频','使用其他播放器（手动选择）']){
  assert(await failure.getByRole('button',{name:option,exact:true}).isVisible());
 }
 pass('无效视频仍说明播放失败并提供三个播放选项');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors},null,2));
}catch(error){
 await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});
 throw error;
}finally{await desktop.close().catch(()=>{});}

