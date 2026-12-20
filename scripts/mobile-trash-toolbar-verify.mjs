import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url);
const sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,qaRoot,command,errors}=await launchIsolated(process.argv[2],'mobile-trash-toolbar',{launchTimeout:60000});
console.log(qaRoot);
const button=(surface,name)=>surface.getByRole('button',{name,exact:true});
let phone;
try{
  await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
  const source=path.join(qaRoot,'photos');
  await mkdir(source);
  for(const [index,name] of ['one.jpg','two.jpg','three.jpg'].entries()){
    await sharp({create:{width:180,height:110,channels:3,background:['teal','orange','navy'][index]}}).jpeg().toFile(path.join(source,name));
  }
  await command({type:'roots.addAndScan',absolutePath:source});
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const state=await command({type:'lan.start',address:'127.0.0.1',port});
  const pair=await command({type:'lan.pair',accountId:'local'});
  const event=desktop.waitForEvent('window');
  await desktop.evaluate(async({BrowserWindow},url)=>{
    const win=new BrowserWindow({width:320,height:790,webPreferences:{partition:'mobile-trash-toolbar-test'}});
    win.setContentSize(320,760);
    await win.loadURL(url);
  },state.url);
  phone=await event;
  phone.setDefaultTimeout(15000);
  phone.on('pageerror',error=>errors.push(error.message));
  await phone.getByLabel('配对码',{exact:true}).fill(pair.pairing.code);
  await button(phone,'连接图库').click();
  const editBar=phone.locator('.batch-bar');
  await button(phone,'多选').click();
  assert.equal(await button(editBar,'移入回收站').isEnabled(),false);
  await button(phone,'one.jpg').click();
  await button(phone,'two.jpg').click();
  const adjacent=await editBar.locator('.batch-bar-operations').evaluate(node=>{
    const [edit,trash]=node.querySelectorAll('button');
    const a=edit.getBoundingClientRect(),b=trash.getBoundingClientRect();
    return {width:innerWidth,gap:b.left-a.right,sameRow:Math.abs(a.top-b.top)<2,contained:b.right<=innerWidth};
  });
  assert(adjacent.width>=320&&adjacent.width<=325);
  assert(adjacent.sameRow&&adjacent.gap>=6&&adjacent.contained,JSON.stringify(adjacent));
  await phone.screenshot({path:path.join(qaRoot,'adjacent-actions.png'),scale:'css'});
  const editor=phone.getByRole('dialog',{name:'批量编辑',exact:true});
  await button(editBar,'编辑').click();
  await editor.waitFor();
  assert.equal((await editor.getByLabel('操作',{exact:true}).locator('option').allTextContents()).includes('移入回收站'),false);
  await button(editor,'关闭').click();
  const confirm=phone.getByRole('alertdialog',{name:'确认删除',exact:true});
  await button(editBar,'移入回收站').click();
  await confirm.getByText(/将选中的 2 项/).waitFor();
  await button(confirm,'取消').click();
  await confirm.waitFor({state:'hidden'});
  await editBar.getByText('已选 2 项',{exact:true}).waitFor();
  assert.equal((await command({type:'trash.list'})).length,0);

  await phone.evaluate(()=>{
    const fetchReal=window.fetch.bind(window);
    const gate=new Promise(resolve=>{window.releaseTrashTest=resolve;});
    window.fetch=async(url,options)=>{
      if(url==='/api/edit'&&JSON.parse(options.body).type==='jobs.start')await gate;
      return fetchReal(url,options);
    };
  });
  await button(editBar,'移入回收站').click();
  await confirm.waitFor();
  await phone.screenshot({path:path.join(qaRoot,'trash-confirmation.png'),scale:'css'});
  await button(confirm,'确认移入回收站').click();
  await confirm.waitFor({state:'hidden'});
  await button(phone,'one.jpg').waitFor({state:'hidden',timeout:1500});
  await button(phone,'two.jpg').waitFor({state:'hidden',timeout:1500});
  await button(phone,'three.jpg').waitFor();
  assert.equal((await command({type:'trash.list'})).length,0);
  await phone.evaluate(()=>window.releaseTrashTest());
  await phone.locator('.batch-toast').filter({hasText:'已移入电脑回收站'}).waitFor();
  assert.equal((await command({type:'trash.list'})).length,2);
  assert.deepEqual(errors,[]);
  await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,adjacent,cancelPreservesSelection:true,optimisticRemoval:true,trashCount:2,errors},null,2));
  console.log('PASS 约 320 像素宽时按钮仍并列；取消保留选区，确认后立即隐藏所选卡片，由电脑端完成任务');
}catch(error){
  await phone?.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});
  throw error;
}finally{await desktop.close().catch(()=>{});}

