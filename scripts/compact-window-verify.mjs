import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
import {controlSpacing} from './control-spacing.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'compact-window',{launchTimeout:60000});
console.log(qaRoot);
const timeout=setTimeout(()=>void desktop.close(),180000),checks=[],reports=[];
const nav=id=>page.locator('.sidebar [data-page="'+id+'"]').click();
const home=page.locator('.library-content'),view=home.locator('.view-select');
const pass=name=>{checks.push(name);console.log('PASS '+name);};
const screenshot=name=>page.screenshot({path:path.join(qaRoot,name+'.png'),scale:'css'});
async function resize(width,height){
 const size=await desktop.evaluate(({BrowserWindow},[w,h])=>{
  const win=BrowserWindow.getAllWindows().find(window=>window.webContents.getURL().includes('index.html'));
  if(win.isMaximized())win.unmaximize();
  win.setContentSize(w,h);
  return {bounds:win.getBounds(),minimum:win.getMinimumSize()};
 },[width,height]);
 console.log(size);
 await page.waitForTimeout(300);
 const dimensions=await page.evaluate(()=>[innerWidth,innerHeight]);
 console.log(dimensions);
 assert(Math.abs(dimensions[0]-width)<5&&Math.abs(dimensions[1]-height)<5);
}
async function check(name,screen=false){
 await page.waitForTimeout(230);
 const problems=await page.evaluate(()=>{
  const list=[],seen=new Set();
  for(const el of document.querySelectorAll('body,#root,.shell,.app-body,.main,.content,.section-head,.section-actions,.organization-footer,.app-header,.viewer-head,.viewer-controls,.viewer-tools,.dialog-footer,.dialog-head,.tag-dialog,.settings-panel,.general-setting-body,.task-panel,.selection-bar,.library-browser,.home-view-toolbar,.page-actions,.organization-settings,.task-row,.album-browser,.tag-management-row,.directory-rule-row,.task-drawer,.public-line,.account-settings,.collection-media-browser,.library-fields,.auth-card,.account-form,button,select,input')){
   if(!el.getClientRects().length||el.closest('[hidden],.filmstrip,.album-children-browser,.axis-months,.viewer-stage,.media-placeholder,.color-panel,[aria-hidden=true]')||getComputedStyle(el).visibility==='hidden')continue;
   const r=el.getBoundingClientRect(),key=el.tagName+'.'+el.className;
   if(!r.width||!r.height||seen.has(key))continue;
   const over=el.scrollWidth-el.clientWidth;
   if(r.right>innerWidth+2||r.left< -2||over>3&&!el.matches('input,select,button')){
    list.push([key,Math.round(r.left),Math.round(r.right),over,el.parentElement.className]);seen.add(key);
   }
  }
  return list;
 });
 if(problems.length)console.log(name,JSON.stringify(problems.slice(0,14)));
 const spacing=await page.evaluate(controlSpacing);
 if(spacing.issues.length)console.log(name,JSON.stringify(spacing.issues.slice(0,10)));
 reports.push({name,problems,spacing});
 if(screen)await screenshot(name);
}
page.setDefaultTimeout(12000);
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const photos=path.join(qaRoot,'图库测试文件夹');await mkdir(photos);
 for(let i=0;i<20;i++)await sharp({create:{width:600+i*8,height:400+(i%4)*125,channels:3,background:['#31567b','#c17a48','#3a9485','#6e659a','#bd9c62'][i%5]}}).jpeg().toFile(path.join(photos,'sample-'+i+'.jpg'));
 await command({type:'roots.addAndScan',absolutePath:photos});
 const ids=(await command({type:'media.list'})).map(row=>row.id);
 const album=await command({type:'albums.create',name:'测试相册'});
 await command({type:'albums.addMedia',id:album.id,mediaIds:ids});
 await command({type:'media.addTag',id:ids[0],tagName:'测试标签'});
 await page.reload();await home.locator('.media-card').first().waitFor();
 for(const [w,h] of [[640,976],[520,480],[800,600],[1024,640],[1180,760]]){
  await resize(w,h);
  await home.waitFor();
  const compact=w<1000;
  assert.equal(await page.locator('.sidebar-toggle').getAttribute('aria-expanded'),String(!compact));
  await check('home-'+w,true);
  if(w===640)assert.equal(await home.locator('.grouped-media-canvas').getAttribute('data-columns'),'3');
  if(w===640||w===520){
   for(const mode of ['list','masonry','time','immersive']){
    await view.selectOption(mode);await check(mode+'-'+w,mode==='list');
   }
   await page.locator('.sidebar-toggle').click();await page.locator('.sidebar-veil').waitFor();
   await page.keyboard.press('Escape');await page.locator('.sidebar-veil').waitFor({state:'hidden'});
   await home.locator('.media-card').first().click();
   for(const [name,title] of [['编辑标签','编辑标签'],['删除','从图库删除']]){
    await home.getByRole('button',{name,exact:true}).click();
    const dialog=page.getByRole('dialog',{name:title,exact:true});await dialog.waitFor();
    await check(name+'-'+w,true);
    const rect=await dialog.boundingBox();
    assert(rect.y>=0&&rect.y+rect.height<=h+1);
    await dialog.getByRole('button',{name:name==='编辑标签'?'完成':'取消',exact:true}).click();await dialog.waitFor({state:'hidden'});
   }
   await home.locator('.media-card').first().dblclick();await page.locator('.viewer-photo.ready').waitFor();
   await check('viewer-'+w,true);await page.keyboard.press('Escape');await page.locator('.media-viewer').waitFor({state:'hidden'});
   await page.locator('.task-entry').click();await page.locator('.task-drawer').waitFor();await check('tasks-'+w,true);
   await page.keyboard.press('Escape');if(await page.locator('.task-drawer').isVisible())await page.locator('.task-entry').click();
   for(const id of ['albums','tags','geo','trash','duplicates','general','theme','account','about']){
    await nav(id);await check(id+'-'+w,w===640||id==='general'||id==='tags');
    if(id==='tags'){
     const tag=page.locator('.tag-management-row .tag-browse').first();await tag.waitFor();
     assert(await tag.evaluate(el=>el.clientWidth>=el.scrollWidth));
     await tag.click();await check('tag-content-'+w,true);
     await page.locator('.tags-content').getByRole('button',{name:'返回上一级',exact:true}).first().click();
    }
    if(id==='albums'){
     if(!await page.locator('.album-media-page').isVisible())await page.locator('.album-cover-card').first().click();
     await check('album-view-'+w,true);
     await page.locator('.album-media-page').getByRole('button',{name:'返回',exact:true}).click();
    }
   }
   await nav('library');
   if(w===640){
    await nav('general');
    for(const lang of ['en','ja','zh-CN']){
     await page.locator('.language-settings select').selectOption(lang);await check('general-'+lang,lang==='en');
     await nav('library');await check('home-'+lang,lang==='en');await nav('general');
    }
    await nav('library');
   }
  }
  pass(w+'×'+h);
 }
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({checks,reports,errors},null,2));
 assert(!reports.some(report=>report.problems.length),'Horizontal overflows detected');
 assert(!reports.some(report=>report.spacing.issues.length),'Control spacing issues detected');
}catch(error){await screenshot('failure').catch(()=>{});throw error;}
finally{clearTimeout(timeout);await desktop.close().catch(()=>{});}
