import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,utimes,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url);
const sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'viewer-motion',{launchTimeout:60000});
const button=(surface,name)=>surface.getByRole('button',{name,exact:true});
console.log(qaRoot);
page.setDefaultTimeout(15000);
let phone;
let surface=page;
try{
  await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
  const directory=path.join(qaRoot,'photos');
  await mkdir(directory);
  for(const [index,name] of ['one.jpg','two.jpg','three.jpg'].entries()){
    const file=path.join(directory,name);
    await sharp({create:{width:3600,height:2160,channels:3,background:['teal','orange','navy'][index]}}).jpeg().toFile(file);
    const date=new Date(2026,11,10-index,12);
    await utimes(file,date,date);
  }
  const {media}=await command({type:'roots.addAndScan',absolutePath:directory});
  const item=media.find(photo=>path.basename(photo.absolutePath)==='one.jpg');
  await page.evaluate(()=>localStorage.setItem('lumina.ui.animations','on'));
  await page.locator('.library-content [data-media-id="'+item.id+'"]').dblclick();
  const viewer=page.getByRole('dialog',{name:'媒体查看器',exact:true});
  const stage=viewer.locator('.viewer-stage');
  const plane=stage.locator('.viewer-photo-plane');
  await viewer.locator('.viewer-photo.ready').waitFor();
  const up=await stage.evaluate(node=>{
    const get=()=>new DOMMatrixReadOnly(getComputedStyle(node.querySelector('.viewer-photo-plane')).transform);
    const rect=node.getBoundingClientRect(),ax=62,ay=-31;
    const action=()=>node.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:rect.left+rect.width/2+ax,clientY:rect.top+rect.height/2+ay}));
    action();
    const first=node.querySelector('.viewer-photo-plane').getAnimations()[0];
    first.pause();first.currentTime=135;
    const mid=get();
    const anchorError=Math.max(Math.abs(mid.a*ax+mid.e-ax),Math.abs(mid.a*ay+mid.f-ay));
    return {mid:mid.a,anchorError};
  });
  assert(up.mid>1.1&&up.anchorError<2,JSON.stringify(up));
  const rewind=await stage.evaluate(node=>{
    const plane=node.querySelector('.viewer-photo-plane');
    const visible=new DOMMatrixReadOnly(getComputedStyle(plane).transform);
    const rect=node.getBoundingClientRect();
    node.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:rect.left+rect.width/2+62,clientY:rect.top+rect.height/2-31}));
    const next=plane.getAnimations()[0],start=new DOMMatrixReadOnly(next.effect.getKeyframes()[0].transform);
    return {visible:visible.a,start:start.a,target:next.effect.getKeyframes().at(-1).transform,active:plane.getAnimations().length};
  });
  assert(Math.abs(rewind.visible-rewind.start)<.01&&rewind.active===1,JSON.stringify(rewind));
  assert.match(rewind.target,/scale\(1\)/);
  await page.waitForFunction(()=>document.querySelector('.viewer-photo-plane')?.getAnimations().length===0);
  await stage.dblclick({position:{x:130,y:130}});
  await page.waitForFunction(()=>{
    const img=document.querySelector('.viewer-photo.ready');
    return img?.naturalWidth===3600&&Math.abs(img.getBoundingClientRect().width-3600)<3;
  });
  await page.evaluate(()=>localStorage.setItem('lumina.ui.animations','off'));
  await stage.dblclick({position:{x:130,y:130}});
  assert.equal(await plane.evaluate(node=>node.getAnimations().length),0);
  assert.equal(await plane.evaluate(node=>new DOMMatrixReadOnly(getComputedStyle(node).transform).a),1);
  console.log('PASS 电脑端双击围绕光标缩放，连续双击从当前帧反向，原图尺寸与关闭动画设置生效');

  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const lan=await command({type:'lan.start',address:'127.0.0.1',port});
  const pair=await command({type:'lan.pair',accountId:'local'});
  const event=desktop.waitForEvent('window');
  await desktop.evaluate(async({BrowserWindow},url)=>{
    const window=new BrowserWindow({width:400,height:850,webPreferences:{partition:'viewer-motion-test'}});
    window.setContentSize(390,824);
    await window.loadURL(url);
  },lan.url);
  phone=await event;
  surface=phone;
  phone.setDefaultTimeout(15000);
  phone.on('pageerror',error=>errors.push(error.message));
  await phone.emulateMedia({reducedMotion:'no-preference'});
  await phone.getByLabel('配对码',{exact:true}).fill(pair.pairing.code);
  await button(phone,'连接图库').click();
  await button(phone,'one.jpg').click();
  await phone.locator('.zoom-photo .zoom-bitmap.is-ready').waitFor();
  const mobileStage=phone.locator('.viewer-stage');
  const cdp=await phone.context().newCDPSession(phone);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await phone.evaluate(()=>{
    window.slideEvents=[];
    document.addEventListener('animationstart',event=>{
      if(event.animationName==='viewer-photo-arrive'){
        window.slideEvents.push(event.target.classList.contains('next')?'next':'previous');
      }
    });
  });
  async function swipe(right){
    const box=await mobileStage.boundingBox(),x=box.x+box.width/2,y=box.y+box.height*.4;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(right?105:-105),y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await swipe(false);
  await phone.getByRole('dialog',{name:'two.jpg',exact:true}).waitFor();
  await phone.waitForFunction(()=>window.slideEvents.length===1);
  await phone.locator('.viewer-photo-slide.incoming').waitFor({state:'hidden'});
  assert.equal(await phone.locator('.viewer-photo-slide.outgoing').count(),0);
  await swipe(true);
  await phone.getByRole('dialog',{name:'one.jpg',exact:true}).waitFor();
  await phone.waitForFunction(()=>window.slideEvents.length===2);
  assert.deepEqual(await phone.evaluate(()=>window.slideEvents),['next','previous']);
  await phone.locator('.viewer-photo-slide.incoming').waitFor({state:'hidden'});
  await phone.evaluate(()=>document.querySelector('.viewer-next').click());
  const incoming=phone.locator('.viewer-photo-slide.incoming.next');
  await incoming.waitFor();
  const oldOffset=await incoming.evaluate(node=>{
    const active=node.getAnimations()[0];
    active.pause();active.currentTime=85;
    return new DOMMatrixReadOnly(getComputedStyle(node).transform).e;
  });
  assert(oldOffset>1);
  await phone.evaluate(()=>document.querySelector('.viewer-prev').click());
  const reversed=phone.locator('.viewer-photo-slide.incoming.previous');
  await reversed.waitFor();
  const resumeOffset=await reversed.evaluate(node=>parseFloat(node.style.getPropertyValue('--photo-slide-start')));
  assert(Math.abs(resumeOffset-oldOffset)<1);
  await reversed.waitFor({state:'hidden'});
  await phone.emulateMedia({reducedMotion:'reduce'});
  await button(phone,'下一张').click();
  await phone.getByRole('dialog',{name:'two.jpg',exact:true}).waitFor();
  assert.equal(await phone.locator('.viewer-photo-slide.incoming').count(),0);
  const stageBox=await mobileStage.boundingBox(),downX=stageBox.x+stageBox.width/2,downY=stageBox.y+stageBox.height*.4;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:downX,y:downY,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:downX,y:downY+125,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await phone.locator('.viewer').waitFor({state:'hidden'});
  await phone.locator('.mobile-gallery').waitFor();
  await cdp.detach();
  assert.deepEqual(errors,[]);
  await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,desktopAnchorError:up.anchorError,desktopReversible:true,desktopMotionPreference:true,mobileDirections:['next','previous'],mobileContinuesFromVisibleFrame:true,mobileReducedMotion:true,viewerSwipeDown:true,errors},null,2));
  console.log('PASS 手机左右滑动触发相反方向的动画，切换结束清理上一张，减少动态效果设置生效；查看器下滑返回列表');
}catch(error){
  await surface.screenshot({path:path.join(qaRoot,'failure.png'),scale:'css'}).catch(()=>{});
  throw error;
}finally{await desktop.close().catch(()=>{});}

