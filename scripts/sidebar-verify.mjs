import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';

const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'sidebar',{launchTimeout:60000});
const checks=[],pass=message=>{checks.push(message);console.log('PASS '+message);};
const timeout=setTimeout(()=>void desktop.close(),140000);
const bar=page.locator('#main-sidebar'),toggle=page.locator('.sidebar-toggle');
const entry=id=>bar.locator('[data-page="'+id+'"]');
const items=['library','albums','tags','geo','trash','duplicates','general','theme','account','about'];
const clip=async file=>{
 await page.mouse.move(500,340);
 const rect=await bar.boundingBox();
 await page.screenshot({path:path.join(qaRoot,file+'.png'),clip:{x:0,y:0,width:Math.max(240,rect.width),height:Math.floor(rect.height+rect.y)},scale:'css'});
};
async function layout(collapsed,count=10){
 await page.waitForFunction(width=>document.querySelector('#main-sidebar')?.offsetWidth===width,collapsed?72:240);
 const result=await bar.evaluate(node=>{
  const entries=[...node.querySelectorAll('button.nav-item')],rect=node.getBoundingClientRect(),nav=node.querySelector('nav');
  return {count:entries.length,icons:entries.filter(el=>el.querySelector('svg')).length,
   labels:entries.filter(el=>el.querySelector('.sidebar-label').getBoundingClientRect().width>0).length,
   centered:entries.every(el=>{const r=el.querySelector('svg').getBoundingClientRect();return Math.abs(r.x+r.width/2-rect.width/2)<1;}),
   fits:nav.scrollWidth<=nav.clientWidth&&nav.scrollHeight<=nav.clientHeight+1,
   main:document.querySelector('.app-body .main').getBoundingClientRect().width};
 });
 assert.equal(result.count,count);assert.equal(result.icons,count);assert.equal(result.labels,collapsed?0:count);
 assert(result.fits,JSON.stringify(result));if(collapsed)assert(result.centered);
 return result.main;
}
page.setDefaultTimeout(13000);
try{
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')).setContentSize(1180,780));
 await bar.waitFor();await page.waitForTimeout(200);
 const first=await layout(false);await clip('expanded');
 assert.equal(await toggle.getAttribute('aria-label'),'收起侧边栏');
 await toggle.click();const second=await layout(true);
 assert.equal(Math.round(second-first),168);await clip('collapsed');
 pass('展开和收起均无溢出，十个图标居中，内容增加 168 像素');
 for(const id of items){
  const item=entry(id);await item.hover();
  const label=await item.getAttribute('aria-label');
  await page.getByRole('tooltip').filter({hasText:label}).waitFor();
  if(id==='duplicates')await page.screenshot({path:path.join(qaRoot,'hint.png'),clip:{x:0,y:0,width:240,height:720},scale:'css'});
  await item.click();await page.waitForFunction(key=>document.querySelector('#main-sidebar [aria-current=page]')?.dataset.page===key,id);
  assert.equal(await bar.locator('.nav-item.active').count(),1);
 }
 await bar.locator('.sidebar-storage-icon').hover();await page.getByRole('tooltip').filter({hasText:'图库存储'}).waitFor();
 pass('逐项悬停与点击验证，选中状态唯一，硬盘图标提供统计');
 await page.mouse.move(480,280);
 await entry('albums').focus();await page.keyboard.press('Shift+Tab');
 await page.waitForFunction(()=>document.activeElement?.dataset.page==='library');
 await page.getByRole('tooltip').filter({hasText:'图库'}).waitFor();
 await page.keyboard.press('Escape');await page.getByRole('tooltip').waitFor({state:'hidden'});
 await page.keyboard.press('Enter');await entry('library').and(page.locator('.active')).waitFor();
 pass('键盘聚焦显示提示，Esc 关闭，Enter 打开页面');
 await page.locator('.header-tools button[title="切换黑色主题"]').click();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');await clip('dark-collapsed');
 await page.reload();await bar.waitFor();await layout(true);
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 await toggle.click();await layout(false);await clip('dark-expanded');
 pass('黑色主题和重载后的收起状态正常');
 await entry('general').click();
 const language=page.locator('.language-settings .language-choice select');await language.waitFor();
 for(const [lang,caption,library] of [['en','Collapse sidebar','Library'],['ja','サイドバーを折りたたむ','ライブラリ']]){
  await language.selectOption(lang);
  await page.waitForFunction(label=>document.querySelector('.sidebar-toggle').getAttribute('aria-label')===label,caption);
  await layout(false);await toggle.click();await layout(true);await entry('library').hover();
  await page.getByRole('tooltip').filter({hasText:library}).waitFor();await toggle.click();
 }
 await language.selectOption('zh-CN');pass('英语与日语下切换和图标提示正确');
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')).setContentSize(1120,720));
 await page.waitForTimeout(250);await layout(false);await toggle.click();await layout(true);
 pass('小窗口展开和收起均能显示全部导航');
 await command({type:'security.setup',username:'owner',password:'sidebar-test-only'});
 await command({type:'security.create',username:'guest',password:'sidebar-test-only'});
 await command({type:'security.logout'});await command({type:'security.login',username:'guest',password:'sidebar-test-only'});
 await page.reload();await bar.waitFor();await layout(true,6);
 for(const id of ['trash','duplicates','general','theme'])assert.equal(await entry(id).count(),0);
 await toggle.click();await layout(false,6);pass('普通账号在两种状态下均不显示管理员专用入口');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,realUserDatabaseAccessed:false},null,2));
 console.log(JSON.stringify({qaRoot,checks:checks.length}));
}catch(error){console.error(qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png'),scale:'css'}).catch(()=>{});throw error;}
finally{clearTimeout(timeout);await desktop.close().catch(()=>{});}
