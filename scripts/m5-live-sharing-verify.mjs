import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),ffmpeg=require('../packages/core/node_modules/ffmpeg-static');
const {desktop,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m5-live-share');
const checks=[],timer=setTimeout(()=>void desktop.close(),160000),pass=title=>{checks.push(title);console.log('PASS '+title);};
async function browser(url,partition){
 const event=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow},{url,partition})=>{
  const w=new BrowserWindow({width:410,height:900,show:true,webPreferences:{partition,nodeIntegration:false,contextIsolation:true}});
  w.setContentSize(390,844);await w.loadURL(url);
 },{url,partition});
 const page=await event;page.setDefaultTimeout(16000);page.on('pageerror',e=>errors.push(e.message));return page;
}
const click=(page,name)=>page.getByRole('button',{name,exact:true}).first().click();
const label=(page,name)=>page.getByLabel(name,{exact:true});
const playing=async page=>page.waitForFunction(()=>{
 const video=document.querySelector('.shared-motion video');
 return !!video&&video.videoWidth>0&&video.currentTime>0&&!video.paused;
});
let phone,shared;
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);
 const video=path.join(root,'配对.mov'),token=Buffer.from(' content.identifier '+randomUUID());
 execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=size=480x320:rate=12','-t','2','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart',video],{windowsHide:true,timeout:20000});
 const photo=await sharp({create:{width:480,height:320,channels:3,background:'#456892'}}).jpeg().toBuffer(),movie=await readFile(video);
 await writeFile(video,Buffer.concat([movie,token]));
 await writeFile(path.join(root,'apple.jpg'),Buffer.concat([photo,token]));
 await writeFile(path.join(root,'android.jpg'),Buffer.concat([photo,Buffer.from(' MicroVideoOffset="'+movie.length+'"'),movie]));
 await command({type:'roots.addAndScan',absolutePath:root});
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const state=await command({type:'lan.start',address:'127.0.0.1',port});
 for(const name of ['apple','android']){
  const pair=await command({type:'lan.pair',accountId:'local'});
  phone=await browser(state.url,'qa-owner-'+name);
  await label(phone,'配对码').fill(pair.pairing.code);await click(phone,'连接图库');
  await click(phone,name+'.jpg');await click(phone,'媒体信息');
  await click(phone,'整理与分享');await click(phone,'创建口令分享');
  const include=label(phone,'同时分享实况片段');await include.waitFor();
  assert(!await include.isChecked());
  if(name==='apple'){
   await phone.locator('a[href$="live.zip"]').waitFor();
   await include.check();await label(phone,'添加文字水印').check();
   assert.equal(await include.count(),0);
   await label(phone,'添加文字水印').uncheck();assert(!await include.isChecked());
   pass('登录后可下载配对 ZIP，实况分享默认不勾选，水印模式不提供实况');
  }
  await label(phone,'允许下载').check();
  if(name==='android'){
   assert.equal(await phone.locator('a[href$="live.zip"]').count(),0);
   await phone.getByText('该原文件内含视频，允许下载会一并提供实况片段。',{exact:true}).waitFor();
   pass('安卓内嵌原件显示下载提醒，无额外 ZIP');
  }
  await include.check();await label(phone,'分享口令，至少8个字符').fill('isolated-share-123');
  await click(phone,'生成分享链接');
  const link=await label(phone,'分享链接').inputValue();
  assert(link.startsWith(state.url+'/#share='));
  shared=await browser(link,'qa-receiver-'+name);
  await label(shared,'分享口令，至少8个字符').fill('isolated-share-123');await click(shared,'打开分享');
  await shared.locator('.shared-live-label').waitFor();
  assert.equal(await shared.locator('.shared-grid article').count(),1);
  const href=await shared.locator('.shared-grid a').getAttribute('href');
  assert(href.endsWith(name==='apple'?'/live.zip':'/original'));
  const downloaded=await shared.evaluate(async href=>{
   const res=await fetch(href);if(!res.ok)return null;
   return Array.from(new Uint8Array(await res.arrayBuffer()));
  },href);
  assert(downloaded);
  const payload=Buffer.from(downloaded);
  if(name==='apple')await writeFile(path.join(qaRoot,'pair.zip'),payload);
  else assert(payload.equals(await readFile(path.join(root,'android.jpg'))));
  await shared.locator('.shared-grid article>button').click();await playing(shared);
  if(name==='android')await shared.setViewportSize({width:844,height:390});
  const close=await shared.locator('.shared-viewer>button').boundingBox(),toggle=await shared.locator('.shared-motion>button').boundingBox();
  assert(Math.abs(close.y-toggle.y)<1&&close.x>toggle.x+toggle.width);
  await shared.screenshot({path:path.join(qaRoot,name+'-live.png')});
  await click(shared,'暂停实况');await shared.waitForFunction(()=>!document.querySelector('.shared-motion video')&&document.querySelector('.shared-motion img')?.naturalWidth>0);
  await click(shared,'播放实况');await playing(shared);
  assert(await shared.evaluate(()=>document.documentElement.style.overflow==='hidden'));
  if(name==='apple')await click(shared,'关闭');else await shared.keyboard.press('Escape');
  await shared.waitForFunction(()=>!document.querySelector('.shared-viewer')&&document.documentElement.style.overflow!=='hidden');
  assert.equal(await shared.locator('video').count(),0);
  pass(name+' 实况分享单项展示、自动播放、暂停、重播、关闭与下载');
  await shared.close();await phone.close();shared=phone=undefined;
 }
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,localOnly:true,syntheticMedia:true},null,2));
 console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);throw error;}
finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
