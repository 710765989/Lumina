import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),ffmpeg=require('../packages/core/node_modules/ffmpeg-static');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m5-mobile-batch',{launchTimeout:60000});
const checks=[],timer=setTimeout(()=>void desktop.close(),180000),pass=name=>{checks.push(name);console.log('PASS '+name);};
page.setDefaultTimeout(13000);
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const label=(p,name)=>p.getByLabel(name,{exact:true});
let phone;
try{
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);
 for(const [name,color] of [['one','#356ca3'],['two','#c97537'],['three','#24a777'],['temp','#456742']]){
  await sharp({create:{width:480,height:320,channels:3,background:color}}).jpeg().toFile(path.join(root,name+'.jpg'));
 }
 execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=size=480x320:rate=1','-frames:v','1','-vf','format=yuv420p10le','-c:v','libaom-av1','-still-picture','1','-cpu-used','8','-threads','2','-color_primaries','bt2020','-color_trc','smpte2084','-colorspace','bt2020nc',path.join(root,'pq.avif')],{windowsHide:true,timeout:20000});
 await command({type:'roots.addAndScan',absolutePath:root});
 const media=await command({type:'media.list'}),find=name=>media.find(m=>path.basename(m.absolutePath)===name);
 const tile=name=>page.locator('[data-media-id="'+find(name).id+'"]').first();
 await tile('pq.avif').locator('.photo-hdr-badge').waitFor();
 assert.equal(await tile('one.jpg').locator('.photo-hdr-badge').count(),0);
 await tile('pq.avif').dblclick();const stage=page.locator('.viewer-stage');
 await stage.locator('.photo-hdr-badge').waitFor();
 const offsets=await stage.locator('.photo-hdr-badge').evaluate(n=>[n.offsetTop,n.offsetLeft]);
 assert(offsets.every(n=>n>0&&n<25));await btn(page.locator('.media-viewer'),'关闭').click();
 pass('桌面图库和大图左上角标出 HDR，普通照片无标识');
 const del=page.getByRole('dialog',{name:'从图库删除'}),choice=del.locator('select');
 async function destination(name,expected,key='Delete'){
  await tile(name).click();await page.keyboard.press(key);await del.waitFor();
  await page.waitForFunction(()=>document.querySelector('.tag-dialog select')?.disabled===false);
  assert.equal(await choice.inputValue(),expected);
 }
 await destination('temp.jpg','software');await choice.selectOption('index');await btn(del,'确认从图库移除').click();await del.waitFor({state:'hidden'});
 assert((await readFile(path.join(root,'temp.jpg'))).length>0);
 await page.reload();await page.locator('.app-header').waitFor();
 await destination('one.jpg','index');await choice.selectOption('system');await btn(del,'取消').click();
 await destination('two.jpg','permanent','Shift+Delete');await btn(del,'确认删除').click();
 await btn(del,'确认永久删除').waitFor();await btn(del,'取消').click();
 await destination('three.jpg','index');await btn(del,'取消').click();
 pass('隔离图库仅移除测试索引，重载后记住上次目的地，取消和 Shift+Delete 不改记录，永久删除仍需二次确认');
 await command({type:'media.addTag',id:find('three.jpg').id,tagName:'旅途'});
 const album=await command({type:'albums.create',name:'手机整理'});
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const state=await command({type:'lan.start',address:'127.0.0.1',port}),pair=await command({type:'lan.pair',accountId:'local'});
 const event=desktop.waitForEvent('window');await desktop.evaluate(async({BrowserWindow},url)=>{
  const w=new BrowserWindow({show:true,width:410,height:900,webPreferences:{nodeIntegration:false,contextIsolation:true,partition:'batch-test'}});
  w.setContentSize(390,844);await w.loadURL(url);
 },state.url);
 phone=await event;phone.on('pageerror',e=>errors.push(e.message));phone.setDefaultTimeout(14000);
 await label(phone,'配对码').fill(pair.pairing.code);await btn(phone,'连接图库').click();
 const card=name=>phone.locator('.mobile-media[data-media-id="'+find(name).id+'"]');
 for(const view of ['grid','list','timeline','masonry']){
  await label(phone,'视图切换').selectOption(view);await card('pq.avif').locator('.photo-hdr-badge').waitFor();
  assert.equal(await phone.locator('.mobile-media .photo-hdr-badge').count(),1);
 }
 await label(phone,'视图切换').selectOption('grid');
 pass('手机四种视图只标识 HDR 照片');
 const verifyPanel=async theme=>{
  await btn(phone,'pq.avif').click();await phone.locator('.viewer-stage .photo-hdr-badge').waitFor();await btn(phone,'媒体信息').click();
  const editor=btn(phone,'整理与分享');await editor.waitFor();
  assert(await phone.evaluate(()=>document.querySelector('.mobile-media-actions>button').getBoundingClientRect().top-document.querySelector('.viewer-edit-links').getBoundingClientRect().bottom>=10));
  await editor.click();await label(phone,'搜索标签').fill('旅途');await label(phone,'选择标签').selectOption({label:'旅途'});
  const values=await phone.locator('.mobile-media-actions').evaluate(node=>{
   function lum(rgb){return rgb.match(/[0-9]+/g).slice(0,3).map(x=>Number(x)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);}
   return [...node.querySelectorAll('input,button,select')].map(n=>{const s=getComputedStyle(n),fg=lum(s.color),bg=lum(s.backgroundColor);return [(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05),s.color,s.backgroundColor,n.tagName];});
  });
  assert(values.length>=6&&values.every(v=>v[0]>=4.5),JSON.stringify(values));
  await label(phone,'搜索标签').evaluate(node=>node.scrollIntoView({block:'center'}));await phone.screenshot({path:path.join(qaRoot,theme+'-editor.png')});await btn(phone,'关闭').click();
  pass(theme+' 编辑按钮独立排列，输入、选择及按钮文字对比度达到 4.5 以上');
 };
 await verifyPanel('light');await btn(phone,'更多').click();await label(phone,'主题').selectOption('dark');await btn(phone,'图库').click();await verifyPanel('dark');
 const sheet=phone.locator('.batch-sheet'),bar=phone.locator('.batch-bar');
 const trashConfirm=phone.getByRole('alertdialog',{name:'确认删除',exact:true});
 async function selectTwo(){
  await btn(phone,'多选').click();await btn(phone,'one.jpg').click();await btn(phone,'two.jpg').click();
  await bar.getByText('已选 2 项',{exact:true}).waitFor();
 }
 async function openTrash(){
  await selectTwo();
  await btn(bar,'移入回收站').click();
  await trashConfirm.waitFor();
 }
 async function edit(action){
  await selectTwo();
  await btn(bar,'编辑').click();await label(sheet,'操作').selectOption(action);
 }
 async function apply(action){
  await btn(sheet,action).click();await sheet.waitFor({state:'hidden'});
  await phone.locator('.batch-toast').filter({hasText:'已完成'}).waitFor();
  await card('one.jpg').waitFor();
 }
 await edit('添加标签');await label(sheet,'选择标签').selectOption({label:'旅途'});
 await phone.screenshot({path:path.join(qaRoot,'batch.png')});await apply('添加标签');
 for(const name of ['one.jpg','two.jpg'])assert((await command({type:'media.tags',id:find(name).id})).some(v=>v.name==='旅途'));
 await edit('移除标签');await label(sheet,'选择标签').selectOption({label:'旅途'});await apply('移除标签');
 for(const name of ['one.jpg','two.jpg'])assert.equal((await command({type:'media.tags',id:find(name).id})).length,0);
 pass('手机真实多选添加和移除共有标签，两张照片均已验证');
 await edit('加入相册');await label(sheet,'选择相册').selectOption(album.id);await apply('加入相册');
 assert.equal((await command({type:'albums.media',id:album.id})).length,2);
 await edit('从相册移出');await label(sheet,'选择相册').selectOption(album.id);await apply('从相册移出');
 assert.equal((await command({type:'albums.media',id:album.id})).length,0);
 pass('两张照片批量加入和移出普通相册');
 await openTrash();await btn(trashConfirm,'确认移入回收站').waitFor();await btn(trashConfirm,'取消').click();
 await btn(bar,'清空').click();await btn(bar,'全选已加载').click();await bar.getByText('已选 4 项',{exact:true}).waitFor();await btn(bar,'取消').click();
 assert.equal((await command({type:'media.list'})).length,4);pass('回收站再次确认后可取消，清空和全选已加载生效');
 await btn(phone,'相册').click();
 await btn(phone,'相册操作 · 手机整理').click();
 await btn(sheet,'重命名').click();await label(sheet,'相册名称').fill('手机相册');
 await btn(sheet,'保存').click();await btn(phone,'相册操作 · 手机相册').waitFor();
 await btn(phone,'新建相册').click();await label(sheet,'相册名称').fill('子相册');
 await label(sheet,'所在位置').selectOption(album.id);await btn(sheet,'保存').click();await sheet.waitFor({state:'hidden'});
 await btn(phone,'相册操作 · 手机相册').click();await btn(sheet,'删除相册').click();
 await sheet.getByText('子相册',{exact:true}).waitFor();await btn(sheet,'确认删除').click();await sheet.waitFor({state:'hidden'});
 assert.equal((await command({type:'media.list'})).length,4);
 pass('手机相册菜单重命名、新建下级、删除前列出子相册并保留原件');
 await btn(phone,'图库').click();await card('one.jpg').waitFor();
 await phone.evaluate(()=>{
  const real=window.fetch.bind(window);
  window.tryCount=0;
  window.fetch=async(url,options)=>{
   if(url==='/api/edit'&&JSON.parse(options.body).type==='jobs.start'){
    window.tryCount++;
    if(window.tryCount===4)window.fetch=real;
    return new Response(JSON.stringify({error:'busy'}),{status:429});
   }
   return real(url,options);
  };
 });
 await openTrash();await btn(trashConfirm,'确认移入回收站').click();
 await card('one.jpg').waitFor({state:'detached',timeout:1500});
 await phone.locator('.batch-toast').filter({hasText:'任务队列已满'}).waitFor();
 assert.equal(await phone.evaluate(()=>window.tryCount),4);
 await card('one.jpg').waitFor();await card('two.jpg').waitFor();
 assert.equal((await command({type:'media.list'})).length,4);
 pass('模拟队列持续满载，三次重试后恢复显示并提示，未误删文件');
 // Hold submission itself until the UI has updated. Drop the first reply
 // after the real PC accepts the task, then check the replay uses its ID.
 await phone.evaluate(()=>{
  const real=window.fetch.bind(window);
  const gate=new Promise(resolve=>{window.allowTrash=resolve;});
  window.trashKeys=[];
  window.fetch=async(url,options)=>{
   if(url==='/api/edit'&&JSON.parse(options.body).type==='jobs.start'){
    window.trashKeys.push(JSON.parse(options.body).requestId);
    await gate;
    const response=await real(url,options);
    if(window.trashKeys.length===1)throw new TypeError('lost response');
    return response;
   }
   return real(url,options);
  };
 });
 await openTrash();await btn(trashConfirm,'确认移入回收站').click();
 await trashConfirm.waitFor({state:'hidden',timeout:1500});
 for(const name of ['one.jpg','two.jpg'])await card(name).waitFor({state:'detached',timeout:1500});
 assert.equal((await command({type:'media.list'})).length,4);
 await phone.evaluate(()=>window.allowTrash());
 await phone.locator('.batch-toast').filter({hasText:'已移入电脑回收站'}).waitFor();
 const keys=await phone.evaluate(()=>window.trashKeys);
 assert.equal(keys.length,2);assert(keys[0]&&keys[0]===keys[1]);
 assert.equal((await command({type:'trash.list'})).length,2);
 pass('手机多选确认后无需等待电脑响应，首次响应丢失后复用同一任务');
 await btn(phone,'three.jpg').click();await btn(phone,'媒体信息').click();await btn(phone,'整理与分享').click();
 await btn(phone,'移入回收站').click();await btn(phone,'确认移入回收站').click();
 await phone.getByRole('dialog',{name:'pq.avif'}).waitFor();
 await card('three.jpg').waitFor({state:'detached'});
 await phone.locator('.batch-toast').filter({hasText:'已移入电脑回收站'}).waitFor();
 assert.equal((await command({type:'trash.list'})).length,3);
 pass('手机单张移入后继续浏览剩余照片，电脑回收站收到文件');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors,localOnly:true},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await (phone??page).screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}
finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
