import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url);
const sharp=require('../packages/core/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'import-restore',{launchTimeout:60000});
console.log(qaRoot);
page.setDefaultTimeout(15000);
const recovery=page.getByRole('dialog',{name:'恢复已移除的媒体',exact:true});
const button=name=>recovery.getByRole('button',{name,exact:true});
try{
  await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
  const library=path.join(qaRoot,'originals'),target=path.join(qaRoot,'imports');
  await mkdir(library);
  await mkdir(target);
  const original=path.join(library,'恢复.jpg'),fresh=path.join(qaRoot,'新文件.jpg');
  const photo=await sharp({create:{width:200,height:120,channels:3,background:'teal'}}).jpeg().toBuffer();
  await writeFile(original,photo);
  await writeFile(fresh,photo);
  const {media:[item]}=await command({type:'roots.addAndScan',absolutePath:library});
  await command({type:'media.removeFromIndex',id:item.id});
  await command({type:'imports.configure',directory:target,skipPrompt:true});
  await page.evaluate(()=>{
    const input=document.createElement('input');
    input.type='file';input.id='qa-originals';input.multiple=true;input.hidden=true;
    document.body.append(input);
  });
  async function drop(paths){
    await page.locator('#qa-originals').setInputFiles(paths);
    await page.evaluate(()=>{
      const data=new DataTransfer();
      for(const file of document.querySelector('#qa-originals').files)data.items.add(file);
      window.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));
    });
    await recovery.waitFor();
  }
  await drop([original]);
  await button('取消').click();
  await recovery.waitFor({state:'hidden'});
  assert.deepEqual(await command({type:'media.list'}),[]);
  assert.deepEqual(await readdir(target),[]);

  await drop([original]);
  await button('跳过已移除项').click();
  await recovery.waitFor({state:'hidden'});
  assert.deepEqual(await command({type:'media.list'}),[]);
  assert.deepEqual(await readdir(target),[]);

  await drop([original,fresh]);
  assert.equal(await recovery.getByText('恢复.jpg',{exact:true}).count(),1);
  assert.equal(await recovery.getByText('新文件.jpg',{exact:true}).count(),0);
  await recovery.screenshot({path:path.join(qaRoot,'restore-confirmation.png')});
  await button('原位恢复').click();
  await recovery.waitFor({state:'hidden'});
  await page.locator('.library-content [data-media-id]').nth(1).waitFor();
  assert.deepEqual(await readdir(library),['恢复.jpg']);
  assert.deepEqual(await readdir(target),['新文件.jpg']);
  assert.deepEqual(await readFile(original),photo);
  const indexed=await command({type:'media.list'});
  assert.equal(indexed.find(entry=>entry.id===item.id).absolutePath,original);
  assert.deepEqual(await command({type:'imports.settings'}),{directory:target,skipPrompt:true});
  assert.deepEqual(errors,[]);
  await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,cancel:true,skip:true,restoreAtOriginalPath:true,onlyNewMediaCopied:true,skipPromptStillAsksForRestore:true,errors},null,2));
  console.log('PASS 记住导入路径时仍询问是否原位恢复；可取消、跳过或恢复，混合批次只复制新文件');
}catch(error){
  await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});
  throw error;
}finally{await desktop.close();}

