import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),ffmpeg=require('../packages/core/node_modules/ffmpeg-static');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m5-hdr-preview');
const checks=[],timer=setTimeout(()=>void desktop.close(),170000),pass=title=>{checks.push(title);console.log('PASS '+title);};
const run=args=>execFileSync(ffmpeg,['-y','-v','error','-f','lavfi','-i','testsrc2=size=720x480:rate=15',...args],{windowsHide:true,timeout:25000});
const fingerprint=async file=>createHash('sha256').update(await readFile(file)).digest('hex');
const viewer=page.getByRole('dialog',{name:'媒体查看器',exact:true}),button=name=>viewer.getByRole('button',{name,exact:true});
page.setDefaultTimeout(18000);
const mode=async high=>page.evaluate(high=>{window.__hdrTest.matches=high;window.__hdrTest.dispatchEvent(new Event('change'));},high);
const photoReady=async kind=>page.waitForFunction(kind=>{
 const img=document.querySelector('.viewer-photo.ready');
 return img&&img.complete&&img.naturalWidth>0&&img.getAttribute('src')?.includes(kind);
},kind);
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);
 for(const transfer of ['smpte2084','arib-std-b67','bt709']){
  const isHdr=transfer!=='bt709';
  run(['-frames:v','1','-vf','format=yuv420p10le','-c:v','libaom-av1','-still-picture','1','-cpu-used','8','-threads','2','-color_primaries',isHdr?'bt2020':'bt709','-color_trc',transfer,'-colorspace',isHdr?'bt2020nc':'bt709',path.join(root,transfer+'.avif')]);
 }
 run(['-t','8','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-color_primaries','bt2020','-color_trc','smpte2084','-colorspace','bt2020nc',path.join(root,'pq.mp4')]);
 await command({type:'roots.addAndScan',absolutePath:root});
 const media=await command({type:'media.list',limit:100}),find=name=>media.find(m=>path.basename(m.absolutePath)===name);
 assert.equal(media.length,4);
 const hashes=await Promise.all(media.map(row=>fingerprint(row.absolutePath)));
 const open=async name=>{await page.locator('[data-media-id="'+find(name).id+'"]').first().dblclick();await viewer.waitFor();};
 for(const item of media.filter(m=>m.kind==='photo')){
  const thumb=await command({type:'media.thumbnail',id:item.id});
  const preview=await command({type:'media.previewPath',id:item.id});
  assert.equal((await sharp(thumb.cachePath).metadata()).width,640);
  assert.equal((await sharp(preview.cachePath).metadata()).width,720);
  const before=(await stat(preview.cachePath)).mtimeMs;
  assert.equal((await command({type:'media.previewPath',id:item.id})).cachePath,preview.cachePath);
  assert.equal((await stat(preview.cachePath)).mtimeMs,before);
 }
 pass('10 位 PQ、HLG 和 SDR AVIF 均能生成缩略图和预览，并复用已生成的缓存');
 await page.evaluate(()=>{
  const original=window.matchMedia.bind(window);
  window.__hdrTest=Object.assign(new EventTarget(),{matches:false});
  window.matchMedia=query=>query==='(dynamic-range: high)'?window.__hdrTest:original(query);
 });
 await open('smpte2084.avif');await photoReady('preview');
 await button('使用 HDR 原片').click();await photoReady('original');
 await button('100%').click();await photoReady('original');
 await button('使用 SDR 预览').click();await photoReady('preview');await button('关闭').click();
 pass('模拟 SDR 显示器默认使用 SDR，支持原片、100% 和切回预览');
 await mode(true);await open('arib-std-b67.avif');await photoReady('original');
 await button('详情').click();await viewer.getByText('已报告 HDR 支持',{exact:true}).waitFor();
 await viewer.getByText('原片',{exact:true}).waitFor();await page.screenshot({path:path.join(qaRoot,'hdr-original.png')});
 await mode(false);await photoReady('preview');await mode(true);await photoReady('original');
 pass('模拟屏幕动态范围切换，HLG 原片可直接解码，详情同步更新');
 await viewer.locator('.viewer-photo').dispatchEvent('error');await photoReady('preview');
 const note=viewer.locator('.viewer-hdr-note');await note.waitFor();await note.waitFor({state:'hidden',timeout:6500});
 await button('关闭详情').click();await button('关闭').click();
 pass('原片加载失败时自动回退并收起提示');
 await open('bt709.avif');await photoReady('preview');assert.equal(await viewer.locator('.viewer-hdr').count(),0);
 assert.equal(await button('使用 HDR 原片').count(),0);await button('关闭').click();
 pass('10 位 SDR 不显示 HDR 开关');
 await open('pq.mp4');
 await page.waitForFunction(()=>document.querySelector('.viewer-video')?.readyState>=2);
 await viewer.locator('video.viewer-video').evaluate(node=>{node.pause();node.currentTime=2;node.volume=.4;});
 await page.waitForFunction(()=>{const node=document.querySelector('.viewer-video');return node?.paused&&!node.seeking&&node.currentTime>=1.9;});
 for(const [action,source] of [['使用 SDR 预览','playback'],['使用 HDR 原片','original']]){
  await button(action).click();
  await page.waitForFunction(source=>{
   const v=document.querySelector('.viewer-video');
   return v&&v.getAttribute('src')?.includes(source)&&v.videoWidth>0&&v.readyState>=2&&!v.seeking;
  },source,{timeout:40000});
  const snapshot=await viewer.locator('.viewer-video').evaluate(v=>({time:v.currentTime,paused:v.paused,volume:v.volume}));
  assert(snapshot.paused&&Math.abs(snapshot.time-2)<.2&&Math.abs(snapshot.volume-.4)<.01,JSON.stringify(snapshot));
 }
 pass('PQ 标记测试视频在原片和兼容预览之间切换时保持播放进度、暂停和音量');
 assert.deepEqual(hashes,await Promise.all(media.map(row=>fingerprint(row.absolutePath))));
 assert.deepEqual(errors,[]);pass('所有原件哈希不变，窗口无脚本错误');
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,syntheticMedia:true,simulatedDisplay:true,physicalHdrTested:false},null,2));
 console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}
finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
