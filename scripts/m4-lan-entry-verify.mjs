import {writeFile} from 'node:fs/promises';
import path from 'node:path';import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m4-lan-entry'),checks=[],timer=setTimeout(()=>void desktop.close(),120000);
const pass=name=>{checks.push(name);console.log('PASS '+name);};
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 await page.evaluate(()=>localStorage.setItem('lumina.general.collapsed.v1',JSON.stringify({lan:true})));
 for(const theme of ['light','dark']){
  if(theme==='dark')await page.getByTitle('切换黑色主题',{exact:true}).click();
  for(let index=0;index<3;index++){
   await page.locator('.sidebar .nav-item').filter({hasText:index%2?'主题':'图库'}).click();
   await page.evaluate(()=>{window.__lanFrames=[];window.__lanTracking=true;const frame=()=>{const node=document.querySelector('details[data-setting="lan"]');if(node){const rect=node.getBoundingClientRect();window.__lanFrames.push({open:node.open,top:rect.top,height:innerHeight,state:node.querySelector('.lan-state')?.textContent});}if(window.__lanTracking)requestAnimationFrame(frame);};requestAnimationFrame(frame);});
   await page.getByTitle('局域网状态',{exact:true}).click();await page.getByLabel('网络地址',{exact:true}).waitFor();
   await page.waitForFunction(()=>window.__lanFrames.length>=8);
   const frames=await page.evaluate(()=>{window.__lanTracking=false;return window.__lanFrames;});
   assert(frames.length>0);assert(frames.every(frame=>frame.open));assert(frames[0].top>=-1&&frames[0].top<frames[0].height/3,JSON.stringify(frames));assert(Math.max(...frames.map(frame=>frame.top))-Math.min(...frames.map(frame=>frame.top))<3,JSON.stringify(frames));
   assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('lumina.general.collapsed.v1'))).lan,false);
   await writeFile(path.join(qaRoot,theme+'-'+index+'-frames.json'),JSON.stringify(frames,null,2));
   await page.locator('details[data-setting="lan"]>summary').click();
  }
  pass(theme+'主题：从图库/主题页连续进入3次，首帧已展开并定位，无平滑滚动跳动，展开状态正确记住');
 }
 await page.getByTitle('局域网状态',{exact:true}).click();await page.getByLabel('网络地址',{exact:true}).waitFor();await page.getByLabel('端口',{exact:true}).fill('8766');await page.getByTitle('局域网状态',{exact:true}).click();assert.equal(await page.getByLabel('端口',{exact:true}).inputValue(),'8766');pass('已在局域网设置时再次点击不会重置未保存的端口');
 await page.screenshot({path:path.join(qaRoot,'lan-entry.png')});assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,realUserDatabaseAccessed:false},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
