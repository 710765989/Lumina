import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'album-tag-editor',{launchTimeout:60000});
const checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);};
const button=(root,name)=>root.getByRole('button',{name,exact:true});
const combo=(root,name)=>root.getByRole('combobox',{name,exact:true});
const editor=page.locator('.album-editor');
const albums=()=>command({type:'albums.list'});
page.setDefaultTimeout(13000);
async function edit(name){
 await button(page,'相册操作 '+name).click();
 await page.getByRole('menu',{name:'相册操作'}).getByRole('menuitem',{name:'编辑相册',exact:true}).click();
 await editor.waitFor();
}
async function pick(field,label,query,option){
 await combo(field,label).fill(query);
 await page.getByRole('option',{name:'#'+option.replaceAll(' > ',' / '),exact:true}).click();
}
async function create(field,queryLabel,name){
 await combo(field,queryLabel).fill(name);
 await button(field,'新建标签').click();
 const tag=page.getByRole('dialog',{name:'新建标签',exact:true});
 await tag.waitFor();
 assert.equal(await tag.getByLabel('Tag 名',{exact:true}).inputValue(),name);
 async function checkParentSpacing(){
  const gap=await tag.locator('.tag-parent-options').evaluate(field=>{
   const hint=field.querySelector(':scope > .dialog-hint');
   const search=field.querySelector('.tag-parent-search');
   return search.getBoundingClientRect().top-hint.getBoundingClientRect().bottom;
  });
  assert(gap>=7.5&&gap<=8.5,'父标签提示与搜索框间距应为 8px，实测 '+gap);
 }
 await checkParentSpacing();
 if(name==='相册内新建'){
  const parent=tag.getByRole('checkbox',{name:'父标签 原有设置',exact:true});
  await parent.check();
  await tag.getByText('已选择 1 个父标签',{exact:true}).waitFor();
  await checkParentSpacing();
  await tag.locator('.tag-parent-options').screenshot({path:path.join(qaRoot,'parent-tag-spacing.png'),scale:'css'});
  await parent.uncheck();
 }
 await button(tag,'保存').click();
 await tag.waitFor({state:'hidden'});
}
try{
 console.log(qaRoot);
 await desktop.evaluate(({BrowserWindow})=>{
  const window=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('index.html'));
  if(window.isMaximized())window.unmaximize();
  window.setContentSize(640,900);
 });
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const folder=path.join(qaRoot,'photos');await mkdir(folder);
 const jpeg=await sharp({create:{width:480,height:320,channels:3,background:'orange'}}).jpeg().toBuffer();
 for(const file of ['a.jpg','b.jpg'])await writeFile(path.join(folder,file),jpeg);
 await command({type:'roots.addAndScan',absolutePath:folder});
 const [first,second]=await command({type:'media.list',sortBy:'name',sort:'asc'});
 const legacy=await command({type:'tags.create',name:'原有设置'});
 const a=await command({type:'tags.create',name:'家庭'});
 const b=await command({type:'tags.create',name:'朋友'});
 const child=await command({type:'tags.create',name:'旅行',parentIds:[a.id,b.id]});
 await command({type:'media.addTag',id:first.id,tagName:'旅行',pathIds:[b.id,child.id]});
 await command({type:'media.addTag',id:second.id,tagName:'旅行',pathIds:[b.id,child.id]});
 const album=await command({type:'albums.edit',name:'普通测试相册',description:'保留已有设置',tagIds:[legacy.id]});
 await command({type:'albums.addMedia',id:album.id,mediaIds:[first.id]});
 await page.reload();
 await page.locator('.sidebar [data-page="albums"]').click();
 await edit('普通测试相册');
 const ordinary=editor.getByRole('region',{name:'普通相册标签',exact:true});
 assert.equal(await ordinary.getByText('#原有设置（所有路径）',{exact:true}).count(),1);
 await pick(ordinary,'搜索相册标签','旅行','朋友 > 旅行');
 await ordinary.getByText('#朋友 > 旅行',{exact:true}).waitFor();
 assert.equal(await ordinary.getByText('#家庭 > 旅行',{exact:true}).count(),0);
 await create(ordinary,'搜索相册标签','相册内新建');
 await ordinary.getByText('#相册内新建',{exact:true}).waitFor();
 await page.screenshot({path:path.join(qaRoot,'ordinary-new-tags.png'),scale:'css'});
 await button(editor,'保存').click();await editor.waitFor({state:'hidden'});
 const assigned=(await albums()).find(row=>row.id===album.id);
 const created=(await command({type:'tags.list'})).find(row=>row.name==='相册内新建');
 assert.deepEqual(assigned.tagIds,[legacy.id]);
 assert(assigned.tagPaths.some(row=>JSON.stringify(row)===JSON.stringify([b.id,child.id])));
 assert(assigned.tagPaths.some(row=>JSON.stringify(row)===JSON.stringify([created.id])));
 await edit('普通测试相册');
 await button(ordinary,'从此设置移除标签 相册内新建').click();
 await button(editor,'保存').click();await editor.waitFor({state:'hidden'});
 assert(!(await albums()).find(row=>row.id===album.id).tagPaths.some(row=>row.includes(created.id)));
 assert((await command({type:'media.tags',id:first.id})).some(row=>row.id===created.id));
 pass('普通相册能按路径搜索、保留原有规则、自动选中新建标签；解除设置仍保留已应用到照片的标签');

 await button(page,'+新建智能相册').click();
 await editor.getByLabel('相册名称',{exact:true}).fill('路径智能测试');
 await pick(editor,'搜索包含标签','旅行','朋友 > 旅行');
 await editor.getByText('当前匹配 2 项',{exact:true}).waitFor();
 await editor.locator('.album-exclude-section>summary').click();
 const exclude=editor.getByRole('group',{name:'搜索排除标签',exact:true});
 await create(exclude,'搜索排除标签','相册专用排除');
 await exclude.getByText('#相册专用排除',{exact:true}).waitFor();
 const duplicateIds=await editor.evaluate(node=>{
  const ids=[...node.querySelectorAll('input[role=combobox]')].map(el=>el.getAttribute('aria-controls'));
  return new Set(ids).size!==ids.length;
 });
 assert.equal(duplicateIds,false);
 await editor.getByText('当前匹配 2 项',{exact:true}).waitFor();
 await button(editor,'保存').click();await editor.waitFor({state:'hidden'});
 const smart=(await albums()).find(row=>row.name==='路径智能测试');
 assert.equal(smart.kind,'smart');
 assert.deepEqual(smart.rule.tagFilters[0].pathIds,[b.id,child.id]);
 const hidden=(await command({type:'tags.list'})).find(tag=>tag.name==='相册专用排除');
 assert.deepEqual(smart.rule.notTagFilters[0].pathIds,[hidden.id]);
 await command({type:'media.addTag',id:first.id,tagName:hidden.name,pathIds:[hidden.id]});
 assert.deepEqual((await command({type:'albums.media',id:smart.id})).map(row=>row.id),[second.id]);
 pass('智能相册包含和排除可独立搜索，排除栏新建标签自动加入并随媒体标签实时过滤');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors},null,2));
}catch(error){
 await page.screenshot({path:path.join(qaRoot,'failure.png'),scale:'css'}).catch(()=>{});
 throw error;
}finally{await desktop.close().catch(()=>{});}

