import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,utimes,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url);
const sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,qaRoot,command,errors}=await launchIsolated(process.argv[2],'mobile-viewer-dismiss',{launchTimeout:60000});
console.log(qaRoot);
let phone;
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const dir=path.join(qaRoot,'photos');await mkdir(dir);
 const image=await sharp({create:{width:320,height:220,channels:3,background:'cornflowerblue'}}).jpeg().toBuffer();
 for(const [index,name] of ['one.jpg','two.jpg'].entries()){
  const file=path.join(dir,name);await writeFile(file,image);
  const date=new Date(2026,11,1-index);await utimes(file,date,date);
 }
 await command({type:'roots.addAndScan',absolutePath:dir});
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const lan=await command({type:'lan.start',address:'127.0.0.1',port});
 const pairing=await command({type:'lan.pair',accountId:'local'});
 const event=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow},url)=>{
  const win=new BrowserWindow({width:390,height:820,webPreferences:{partition:'viewer-dismiss-test'}});
  await win.loadURL(url);
 },lan.url);
 phone=await event;phone.setDefaultTimeout(18000);
 phone.on('pageerror',error=>errors.push(error.message));
 await phone.getByLabel('配对码',{exact:true}).fill(pairing.pairing.code);
 await phone.getByRole('button',{name:'连接图库',exact:true}).click();
 await phone.getByRole('button',{name:'one.jpg',exact:true}).click();
 await phone.locator('.zoom-photo').waitFor();
 await phone.locator('.zoom-photo .zoom-bitmap.is-ready').waitFor();
 const stage=phone.locator('.viewer-stage'),rect=await stage.boundingBox();
 const arrows=await Promise.all([phone.locator('.viewer-prev'),phone.locator('.viewer-next')].map(node=>node.boundingBox()));
 for(const arrow of arrows)assert(Math.abs(arrow.y+arrow.height/2-(rect.y+rect.height/2))<1);
 const x=rect.x+rect.width/2,y=rect.y+rect.height*.35;
 await phone.mouse.move(x,y);await phone.mouse.down();await phone.mouse.move(x,y+135,{steps:6});
 await phone.waitForFunction(()=>document.querySelector('.viewer')?.dataset.dismissPhase==='dragging');
 const dragState=await phone.locator('.viewer').evaluate(node=>({
  scale:new DOMMatrixReadOnly(getComputedStyle(node.querySelector('.viewer-surface')).transform).a,
  backdrop:node.style.getPropertyValue('--dismiss-backdrop'),
  controls:getComputedStyle(node.querySelector('.viewer-surface>header')).opacity,
 }));
 assert(dragState.scale<1&&Number(dragState.backdrop)<1&&Number(dragState.controls)<1);
 await phone.mouse.up();
 await phone.locator('.viewer').waitFor({state:'hidden'});
 await phone.locator('.mobile-gallery').waitFor();
 assert.equal(await phone.locator('.mobile-media').count(),2);
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,swipeDownReturnsToList:true,arrowsVerticallyCentered:true,mediaCount:2,errors},null,2));
 console.log('PASS 查看照片下滑关闭查看器，仍停留当前图库列表');
}catch(error){console.log('QA STATE',phone?.url(),await phone?.locator('body').innerText().catch(()=>''),errors);await phone?.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}
finally{await desktop.close().catch(()=>{});}

