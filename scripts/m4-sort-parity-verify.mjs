import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile,utimes} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m4-sort-parity'),checks=[],timer=setTimeout(()=>void desktop.close(),150000);let phone;
const pass=name=>{checks.push(name);console.log('PASS '+name);};
async function until(test){const start=Date.now();while(!await test()){if(Date.now()-start>25000)throw Error('排序状态等待超时');await new Promise(resolve=>setTimeout(resolve,80));}}
try{
 const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);for(const [i,name] of ['zeta.jpg','alpha.jpg','middle.jpg','none.jpg'].entries()){
  const file=path.join(root,name);let image=sharp({create:{width:160+i*55,height:120,channels:3,background:i?'#497caa':'#e0a260'}}).jpeg();if(i<3)image=image.withExif({IFD2:{DateTimeOriginal:`200${i+1}:01:01 12:00:00`}});await image.toFile(file);const modified=new Date(`${2024-i}-06-01T12:00:00Z`);await utimes(file,modified,modified);
 }
 await command({type:'roots.addAndScan',absolutePath:root});const order=async(sortBy,sort)=>(await command({type:'media.search',query:'',sortBy,sort,limit:100})).map(row=>row.id);assert.notDeepEqual(await order('fileTime','desc'),await order('capturedAt','desc'));
 const orderDefault=await order('fileTime','desc');const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));const state=await command({type:'lan.start',address:'127.0.0.1',port}),pair=await command({type:'lan.pair',accountId:'local'});
 const win=desktop.waitForEvent('window');await desktop.evaluate(async({BrowserWindow},url)=>{const win=new BrowserWindow({width:410,height:900,show:true,webPreferences:{contextIsolation:true,nodeIntegration:false}});win.setContentSize(390,844);await win.loadURL(url);},state.url);phone=await win;phone.setDefaultTimeout(15000);phone.on('pageerror',error=>errors.push(error.message));await phone.getByLabel('配对码',{exact:true}).fill(pair.pairing.code);await phone.getByRole('button',{name:'连接图库',exact:true}).click();
 const ids=()=>phone.locator('.mobile-media').evaluateAll(rows=>rows.map(row=>row.dataset.mediaId)),same=async expected=>JSON.stringify(await ids())===JSON.stringify(expected);await until(()=>same(orderDefault));
 assert.equal(await phone.getByLabel('排序依据',{exact:true}).inputValue(),'fileTime');assert.equal(await phone.getByLabel('排序方向',{exact:true}).inputValue(),'desc');pass('默认文件时间倒序与PC一致，测试照片的拍摄时间和文件时间确实不同');
 for(const sortBy of ['fileTime','capturedAt','name','size'])for(const sort of ['asc','desc']){await phone.getByLabel('排序依据',{exact:true}).selectOption(sortBy);await phone.getByLabel('排序方向',{exact:true}).selectOption(sort);const expected=await order(sortBy,sort);await until(()=>same(expected));}pass('四个排序字段的正序及倒序，网页实际列表均与PC查询顺序一致');
 await phone.getByLabel('排序依据',{exact:true}).selectOption('fileTime');await phone.getByLabel('视图切换',{exact:true}).selectOption('timeline');await until(async()=>(await phone.locator('.month-heading').first().innerText()).includes('2024'));await phone.getByLabel('排序依据',{exact:true}).selectOption('capturedAt');await until(async()=>(await phone.locator('.month-heading').first().innerText()).includes('2021'));pass('时间视图按所选文件时间或拍摄时间分组');
 await phone.getByLabel('排序依据',{exact:true}).selectOption('name');await phone.getByLabel('排序方向',{exact:true}).selectOption('asc');const expected=await order('name','asc');await until(()=>same(expected));await phone.reload();await phone.getByLabel('排序依据',{exact:true}).waitFor();await until(()=>same(expected));assert.equal(await phone.getByLabel('排序依据',{exact:true}).inputValue(),'name');assert.equal(await phone.getByLabel('排序方向',{exact:true}).inputValue(),'asc');pass('重新打开页面记住排序字段与方向');
 for(const [language,field,direction] of [['en','Sort by','Sort direction'],['ja','並び替え基準','並び順']]){await phone.getByLabel('Language',{exact:true}).selectOption(language);await phone.getByLabel(field,{exact:true}).waitFor();await phone.getByLabel(direction,{exact:true}).waitFor();assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}await phone.getByLabel('Language',{exact:true}).selectOption('zh-CN');await phone.screenshot({path:path.join(qaRoot,'mobile-sorting.png')});pass('中英日排序控件与390像素布局正常，无横向溢出');
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,checks,errors,realUserDatabaseAccessed:false},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await (phone??page).screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}

