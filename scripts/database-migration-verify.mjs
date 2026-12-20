import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url);
const { _electron:electron }=require(process.env.LUMINA_PLAYWRIGHT_PATH||'playwright');
const executable=path.resolve(process.argv[2]);
let {desktop,page,qaRoot,command,errors}=await launchIsolated(executable,'database-migration',{launchTimeout:60000});
const checks=[],pass=label=>{checks.push(label);console.log('PASS '+label);};
const timer=setTimeout(()=>void desktop.close(),160000);
const panel=()=>page.getByRole('region',{name:'数据迁移',exact:true});
const button=(region,name)=>region.getByRole('button',{name,exact:true});
const settings=async()=>{
 page.setDefaultTimeout(14000);
 await page.locator('.sidebar .nav-item').filter({hasText:'常规'}).click();
 await panel().getByLabel('当前数据库路径',{exact:true}).waitFor();
 await panel().evaluate(node=>node.scrollIntoView({block:'center'}));
};
const userData=path.join(qaRoot,'user-data'),target=path.join(qaRoot,'独立索引'),db=path.join(target,'lumina.db');
async function openAgain(){
 await desktop.close();
 const env={...process.env,LUMINA_TEST_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await electron.launch({executablePath:executable,args:['--user-data-dir='+userData],env,timeout:60000});
 assert.equal(await desktop.evaluate(({app})=>app.getPath('userData')),userData);
 for(let i=0;i<300;i++){
  const p=desktop.windows().find(w=>w.url().includes('index.html'));
  if(p&&await p.locator('.app-header').count().catch(()=>0)){
   page=p;page.on('pageerror',err=>errors.push(err.message));
   command=input=>page.evaluate(value=>window.lumina.command(value),input);
   return;
  }
  await new Promise(r=>setTimeout(r,100));
 }
 throw Error('迁移后未进入主界面');
}
try{
 await mkdir(target);
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const original=(await command({type:'database.status'})).database,cache=(await command({type:'cache.settings'})).directory;
 assert.equal(original,path.join(userData,'data','lumina.db'));
 await command({type:'albums.create',name:'保留相册'});
 await settings();assert.equal(await panel().getByLabel('当前数据库路径',{exact:true}).inputValue(),original);
 const choose=async folder=>{
  await desktop.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]});},folder);
  await button(panel(),'迁移数据库').click();
 };
 await choose(path.dirname(original));
 await panel().getByRole('alert').filter({hasText:'重叠'}).waitFor();
 pass('常规页显示只读原路径，拒绝重叠目录');
 const plan=async()=>{
  await choose(target);
  const confirm=page.getByRole('dialog',{name:'迁移数据库'});
  await confirm.getByText(/目标可用空间/).waitFor();
  assert(await confirm.getByRole('checkbox',{name:'在原目录保留数据库备份'}).isChecked());
  assert.equal(await confirm.getByLabel('目标目录或文件').inputValue(),db);
  await button(confirm,'安排迁移').click();
  await button(panel(),'重启并迁移').waitFor();
 };
 await plan();await button(panel(),'取消迁移').click();await button(panel(),'迁移数据库').waitFor();
 assert.equal((await command({type:'database.status'})).pending,null);
 pass('可以取消迁移并保留原库');
 await plan();await panel().screenshot({path:path.join(qaRoot,'pending.png')});
 await command({type:'albums.create',name:'重启前新增'});
 await openAgain();await settings();
 await panel().getByText(/数据库迁移已完成/).waitFor();
 const state=await command({type:'database.status'});
 assert.equal(state.database,db);assert(state.result.ok);assert((await stat(state.result.previous)).size>0);
 assert.equal((await command({type:'cache.settings'})).directory,cache);
 assert.equal((await command({type:'backup.status'})).databasePath,db);
 assert.equal((await command({type:'albums.list'})).length,2);
 await panel().screenshot({path:path.join(qaRoot,'completed.png')});
 pass('退出再启动完成迁移，保留最新相册、原库副本和独立缓存设置');
 await button(panel(),'缓存设置').click();await page.getByRole('button',{name:'更改缓存目录',exact:true}).waitFor();
 await command({type:'albums.create',name:'新库写入'});
 await openAgain();
 assert.equal((await command({type:'database.status'})).database,db);
 assert.equal((await command({type:'albums.list'})).length,3);
 pass('再次启动仍打开新库，能读到迁移后的写入');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({checks,errors,ok:true,realUserDatabaseAccessed:false},null,2));
 console.log(JSON.stringify({qaRoot,ok:true,checks:checks.length}));
}catch(error){
 console.error(qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;
}finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
