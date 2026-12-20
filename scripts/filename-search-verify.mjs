import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,utimes,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url);
const sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'filename-search',{launchTimeout:60000});
console.log(qaRoot);
page.setDefaultTimeout(15000);
const home=page.locator('.library-content');
const sidebar=page.locator('.sidebar');
const typeMenu=surface=>surface.getByRole('listbox',{name:'搜索类型',exact:true});
const field=surface=>surface.getByLabel('搜索当前媒体',{exact:true});
const card=(surface,id)=>surface.locator('[data-media-id="'+id+'"]');

async function verifyPlainInput(surface,match,tagOnly){
  const input=field(surface);
  await input.click();
  await typeMenu(surface).waitFor();
  await typeMenu(surface).getByRole('option',{name:'标签',exact:true}).hover();
  const submenu=surface.getByRole('listbox',{name:'标签条件',exact:true});
  await submenu.waitFor();
  await input.fill('海边');
  await typeMenu(surface).waitFor({state:'hidden'});
  await submenu.waitFor({state:'hidden'});
  await card(surface,match).waitFor();
  await card(surface,tagOnly).waitFor({state:'hidden'});
  await input.press('Enter');
  await input.click();
  assert.equal(await typeMenu(surface).count(),0);
  assert.equal(await input.inputValue(),'海边');
  await input.fill('');
  await typeMenu(surface).waitFor();
  await card(surface,tagOnly).waitFor();
}

try{
  await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
  const folder=path.join(qaRoot,'photos');
  await mkdir(folder);
  const photo=await sharp({create:{width:280,height:180,channels:3,background:'skyblue'}}).jpeg().toBuffer();
  const names=['海边日出.jpg','城市夜景.jpg','乡间公路.jpg'];
  for(const [index,name] of names.entries()){
    const file=path.join(folder,name);
    await writeFile(file,photo);
    const date=new Date(2026,10-index,12,12);
    await utimes(file,date,date);
  }
  const {media}=await command({type:'roots.addAndScan',absolutePath:folder});
  const [match,tagOnly,other]=names.map(name=>media.find(item=>path.basename(item.absolutePath)===name).id);
  await command({type:'tags.create',name:'海边'});
  await command({type:'media.addTag',id:tagOnly,tagName:'海边'});
  const {id:albumId}=await command({type:'albums.edit',name:'试验相册'});
  await command({type:'albums.addMedia',id:albumId,mediaIds:[match,tagOnly,other]});
  await page.reload();
  await card(home,tagOnly).waitFor();
  await verifyPlainInput(home,match,tagOnly);
  console.log('PASS 图库输入中文文件名即搜索，主菜单和子菜单收起，按回车或重新点击保持收起');

  const input=field(home);
  await typeMenu(home).getByRole('option',{name:'标签',exact:true}).hover();
  await home.getByRole('listbox',{name:'标签条件',exact:true}).getByRole('option',{name:'包含',exact:true}).click();
  await input.fill('海边');
  await home.getByRole('listbox',{name:'标签建议',exact:true}).getByRole('option',{name:'#海边',exact:true}).click();
  await home.locator('.search-chip').waitFor();
  await card(home,tagOnly).waitFor();
  await card(home,match).waitFor({state:'hidden'});
  await input.fill('城市');
  await typeMenu(home).waitFor({state:'hidden'});
  await card(home,tagOnly).waitFor();
  await input.fill('公路');
  await home.getByRole('heading',{name:'没有匹配媒体',exact:true}).waitFor();
  await home.locator('.search-chip button').click();
  await card(home,other).waitFor();
  assert.equal(await input.inputValue(),'公路');
  await input.fill('');
  await home.getByRole('option',{name:'文件格式',exact:true}).click();
  await home.getByRole('listbox',{name:'文件格式建议',exact:true}).getByRole('option',{name:'.jpg',exact:true}).click();
  await home.locator('.search-chip').getByText(/文件格式.*\.jpg/).waitFor();
  console.log('PASS 手动标签和格式筛选可用，文件名可以叠加到已经选定的标签筛选');

  await sidebar.locator('[data-page="albums"]').click();
  const albums=page.locator('.page-host:not([hidden])');
  await albums.locator('[data-album-id="'+albumId+'"]').click();
  await card(albums,tagOnly).waitFor();
  await verifyPlainInput(albums,match,tagOnly);
  await field(albums).fill('海边');
  await card(albums,tagOnly).waitFor({state:'hidden'});
  await page.screenshot({path:path.join(qaRoot,'filename-search.png'),scale:'css'});
  assert.deepEqual(errors,[]);
  await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,homeFilename:true,albumFilename:true,explicitTag:true,explicitFormat:true,combinedFilters:true,errors},null,2));
  console.log('PASS 相册内同样按文件名搜索，清空可重新使用手动筛选');
}catch(error){
  await page.screenshot({path:path.join(qaRoot,'failure.png'),scale:'css'}).catch(()=>{});
  throw error;
}finally{await desktop.close();}

