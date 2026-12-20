import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const sharp=createRequire(import.meta.url)('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'duplicate-selection');
const timer=setTimeout(()=>void desktop.close(),115000),checks=[];
const pass=name=>{checks.push(name);console.log('PASS '+name);};
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const checked=scope=>scope.locator('.similar-delete-choice input:checked').count();
page.setDefaultTimeout(12000);
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);
 for(const [count,color] of [[3,'#317ca3'],[18,'#ea9835']]){
  const data=await sharp({create:{width:360,height:240,channels:3,background:color}}).jpeg().toBuffer();
  for(let i=0;i<count;i++)await writeFile(path.join(root,'group-'+count+'-'+i+'.jpg'),data);
 }
 await command({type:'roots.addAndScan',absolutePath:root});
 const job=await command({type:'jobs.start',kind:'duplicates'});
 for(let i=0;i<500;i++){
  const current=await command({type:'jobs.result',id:job.id});
  if(!current.active){assert.equal(current.status,'completed');break;}
  await page.waitForTimeout(30);
 }
 await page.locator('.sidebar .nav-item').filter({hasText:'重复检测'}).click();
 const detection=page.locator('.duplicate-page'),summary=detection.locator('.duplicate-summary');
 const groups=detection.locator('.duplicate-groups>section'),small=groups.filter({hasText:'group-3-'}),big=groups.filter({hasText:'group-18-'});
 const rows=small.locator('.media-row'),keep=small.locator('.keep-copy:disabled');
 await keep.waitFor();
 assert.equal(await groups.count(),2);assert.equal(await checked(detection),0);
 assert.equal(await keep.innerText(),'保留文件');assert.equal(await rows.nth(1).locator('.keep-copy').innerText(),'保留此项');
 await button(small,'全选').click();assert.equal(await checked(small),2);assert.equal(await checked(big),0);
 assert(!await rows.first().getByRole('checkbox').isChecked());
 pass('组内全选只勾选本组的其他副本');
 const next=rows.nth(1),file=await next.locator('strong').innerText();
 await next.locator('.keep-copy').click();
 assert(!await next.getByRole('checkbox').isChecked());assert.equal(await checked(small),1);
 assert.equal(await next.locator('.keep-copy').innerText(),'保留文件');
 await button(small,'清空勾选').click();await button(small,'全选').click();
 assert(await rows.first().getByRole('checkbox').isChecked());
 assert(!await next.getByRole('checkbox').isChecked());assert.equal(await checked(small),2);
 await small.screenshot({path:path.join(qaRoot,'keeper.png')});
 pass('切换保留项立即取消其勾选，下一次全选按新选择执行');
 await button(rows.first(),'对比').click();
 const compare=page.locator('.media-compare-dialog');
 await compare.getByRole('region',{name:'保留文件',exact:true}).waitFor();
 assert.equal(await compare.locator('.compare-pane header span').first().innerText(),file);
 await button(compare,'关闭').click();pass('对比左侧显示当前保留文件');
 await button(summary,'清空勾选').click();await button(summary,'全选').click();
 assert.equal(await big.locator('.media-row').count(),16);
 await big.getByRole('button',{name:/显示更多文件/}).click();
 assert.equal(await checked(big),17);assert.equal(await checked(small),2);
 assert.equal(await detection.locator('.media-row:has(.keep-copy:disabled) input:checked').count(),0);
 await button(summary,'删除').click();
 const preview=page.locator('.cleanup-preview');await preview.waitFor();
 assert.match(await preview.locator('strong').first().innerText(),/本次删除\s*19\s*个文件/);
 assert.equal(await preview.locator('.whole-group-warning').count(),0);
 await preview.locator('details>summary').click();
 assert.equal(await preview.locator('details>p').count(),2);
 assert((await preview.locator('details').innerText()).includes(file));
 await button(page.getByRole('dialog',{name:'从图库删除'}),'取消').click();
 pass('全局全选覆盖未展开条目，21 个文件仅预选 19 个，删除预览保留指定的 2 个');
 await next.getByRole('checkbox').check();await button(small,'删除本组勾选项').click();
 await preview.locator('.whole-group-warning').waitFor();
 assert(await button(page.getByRole('dialog',{name:'从图库删除'}),'确认删除').isDisabled());
 await button(page.getByRole('dialog',{name:'从图库删除'}),'取消').click();
 pass('手动全勾时仍有整组删除二次确认');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,localOnly:true},null,2));
 console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}
finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
