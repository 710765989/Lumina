import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url);
const sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'album-delete-refresh',{launchTimeout:60000});
console.log(qaRoot);
const button=(surface,name)=>surface.getByRole('button',{name,exact:true});
const card=id=>page.locator('[data-album-id="'+id+'"]');
const dialog=page.getByRole('dialog',{name:'删除相册',exact:true});
page.setDefaultTimeout(15000);

async function openDelete(name){
  await button(page,name).click();
  const menu=page.getByRole('menu',{name:'相册操作'});
  await menu.getByRole('menuitem',{name:/^删除(相册|文件夹)$/u}).click();
  await dialog.waitFor();
}

try{
  await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
  const folder=path.join(qaRoot,'photos');
  await mkdir(folder);
  const jpeg=await sharp({create:{width:256,height:160,channels:3,background:'orange'}}).jpeg().toBuffer();
  await writeFile(path.join(folder,'photo.jpg'),jpeg);
  const {media:[photo]}=await command({type:'roots.addAndScan',absolutePath:folder});
  const parent=await command({type:'albums.folder',name:'保留父文件夹'});
  const removed=await command({type:'albums.edit',name:'删除中的相册',parentId:parent.id});
  const child=await command({type:'albums.edit',name:'随父级删除',parentId:removed.id});
  const sibling=await command({type:'albums.edit',name:'独立相册',parentId:parent.id});
  const missingName='其它窗口已删除';
  const missing=await command({type:'albums.edit',name:missingName,parentId:parent.id});
  for(const album of [removed,child,sibling,missing]){
    await command({type:'albums.addMedia',id:album.id,mediaIds:[photo.id]});
  }
  await page.reload();
  await page.locator('.sidebar [data-page="albums"]').click();
  await card(parent.id).click();
  await card(removed.id).click();
  await card(child.id).waitFor();

  await desktop.evaluate(({ipcMain})=>{
    const dispatch=ipcMain._invokeHandlers.get('lumina:command');
    ipcMain.removeHandler('lumina:command');
    ipcMain.handle('lumina:command',async(event,input)=>{
      if(input.type==='albums.list'&&globalThis.blockAlbumCatalog){
        const result=await dispatch(event,input);
        globalThis.catalogReadCount=(globalThis.catalogReadCount??0)+1;
        await new Promise(resolve=>{(globalThis.releaseCatalogReads??=[]).push(resolve);});
        return result;
      }
      return dispatch(event,input);
    });
    globalThis.blockAlbumCatalog=true;
  });
  const catalogReadCount=()=>desktop.evaluate(()=>globalThis.catalogReadCount??0);
  const awaitCatalogRead=async previous=>{
    for(let i=0;i<60;i++){
      if(await catalogReadCount()>previous)return;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw new Error('等待相册列表请求超时');
  };
  const release=(unblock=false)=>desktop.evaluate((_,fully)=>{
    if(fully)globalThis.blockAlbumCatalog=false;
    for(const done of globalThis.releaseCatalogReads.splice(0))done();
  },unblock);
  await page.keyboard.press('F5');
  await awaitCatalogRead(0);
  const readsBefore=await catalogReadCount();

  await openDelete('相册更多操作');
  await button(dialog,'确认删除').click();
  await dialog.waitFor({state:'hidden'});
  await page.getByRole('heading',{name:parent.name,exact:true}).waitFor();
  await card(sibling.id).waitFor();
  assert.equal(await card(removed.id).count(),0);
  assert.equal(await card(child.id).count(),0);
  assert.deepEqual((await command({type:'albums.media',id:sibling.id})).map(item=>item.id),[photo.id]);

  await release();
  await awaitCatalogRead(readsBefore);
  assert.equal(await card(removed.id).count(),0,'过期的相册列表不能恢复已删除的卡片');
  await release(true);
  await page.screenshot({path:path.join(qaRoot,'after-album-delete.png'),scale:'css'});
  console.log('PASS 刷新阻塞时立即移除相册、回到父层级，独立相册保留，旧结果不让卡片重现');

  await desktop.evaluate(()=>{globalThis.blockAlbumCatalog=true;});
  await card(missing.id).waitFor();
  await command({type:'albums.delete',id:missing.id});
  await button(card(missing.id),'相册操作 '+missingName).click();
  await page.getByRole('menuitem',{name:'删除相册',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  await card(missing.id).waitFor({state:'hidden'});
  await release(true);
  assert.deepEqual(errors,[]);
  console.log('PASS 已被删除的旧卡片会被清除，确认框不会停在“相册不存在”');
  await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({immediateRemoval:true,parentNavigation:true,independentAlbum:true,staleRead:true,missingPreview:true,errors},null,2));
}catch(error){
  await page.screenshot({path:path.join(qaRoot,'failure.png'),scale:'css'}).catch(()=>{});
  throw error;
}finally{await desktop.close().catch(()=>{});}

