import {createRequire} from 'node:module';
import {mkdir,readFile,readdir,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';

const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {_electron:electron}=require(process.env.LUMINA_PLAYWRIGHT_PATH||'playwright');
const executable=path.resolve(process.argv[2]);
let {desktop,page,command,qaRoot,errors}=await launchIsolated(executable,'storage-migration',{launchTimeout:60000});
const userData=path.join(qaRoot,'user-data'),checks=[];
const pass=value=>{checks.push(value);console.log('PASS '+value);};
const timeout=setTimeout(()=>void desktop.close().catch(()=>{}),180000);
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const choose=async directory=>desktop.evaluate(({dialog},selected)=>{
 dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});
},directory);
const general=async()=>{
 page.setDefaultTimeout(12000);
 await page.locator('.sidebar [data-page="general"]').click();
};
async function waitFor(check,timeout=12000){
 for(const end=Date.now()+timeout;Date.now()<end;){
  const value=await check();
  if(value)return value;
  await new Promise(resolve=>setTimeout(resolve,8));
 }
 throw new Error('等待验收条件超时');
}
async function reopen(){
 const env={...process.env,LUMINA_TEST_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await electron.launch({executablePath:executable,args:['--user-data-dir='+userData],env,timeout:60000});
 assert.equal(await desktop.evaluate(({app})=>app.getPath('userData')),userData);
 page=await waitFor(async()=>desktop.windows().find(window=>window.url().includes('index.html')&&window.url().startsWith('file:')),20000);
 await page.waitForFunction(()=>document.documentElement.dataset.startup==='ready');
 page.on('pageerror',error=>errors.push(error.message));
 command=request=>page.evaluate(input=>window.lumina.command(input),request);
}
const cacheProgress=()=>page.getByRole('dialog',{name:'媒体缓存迁移进度',exact:true});
const result=async id=>command({type:'jobs.result',id,limit:1});
const done=id=>waitFor(async()=>{
 const job=await result(id);
 return !job.active&&!['running','queued'].includes(job.status)?job:null;
 },25000);
const cachePanel=()=>page.getByRole('region',{name:'缓存设置',exact:true});
async function confirmCache(target,retry=false){
 if(retry)await button(cachePanel(),'重试上次迁移').click();
 else{await choose(target);await button(cachePanel(),'更改缓存目录').click();}
 const dialog=page.getByRole('dialog',{name:'移动媒体缓存',exact:true});
 assert.equal(await dialog.getByLabel('目标目录或文件').inputValue(),target);
 await button(dialog,'确认移动').click();
}
async function killCore(){
 const lock=path.join(userData,'data','.lumina-core-lock','owner.json');
 // The isolated harness has already validated this fixture's userData path.
 const {pid}=JSON.parse(await readFile(lock,'utf8'));
 assert(Number.isInteger(pid)&&pid!==desktop.process().pid&&pid!==process.pid&&pid>0);
 process.kill(pid,'SIGKILL');
 await desktop.close().catch(()=>{});
}

try{
 console.log(qaRoot);
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const source=(await command({type:'cache.settings'})).directory;
 const target=path.join(qaRoot,'relocated-cache');
 assert(path.relative(qaRoot,source)&&!path.relative(qaRoot,source).startsWith('..'));
 await mkdir(source,{recursive:true});
 const names=Array.from({length:224},(_,i)=>'test-'+i+'-'+ 'a'.repeat(16)+'.jpg');
 const clip='playback-'+ 'b'.repeat(64)+'.mp4';
 for(const name of names)await writeFile(path.join(source,name),Buffer.alloc(512*1024,117));
 await writeFile(path.join(source,clip),Buffer.alloc(32*1024*1024,119));
 await general();
 // Delay one preview reply so the test can reliably exercise a late result
 // arriving after the user dismisses the check on a fast disk.
 await desktop.evaluate(({ipcMain})=>{
  const original=ipcMain._invokeHandlers.get('lumina:command');
  ipcMain.removeHandler('lumina:command');
  let releasePreview;
  ipcMain.handle('lumina:command',async(event,command)=>{
   if(command?.type==='cache.movePreview'&&!globalThis.__checkedCancel){
    globalThis.__checkedCancel=true;
    const release=new Promise(resolve=>{releasePreview=resolve;});
    const response=await original(event,command);
    globalThis.__previewScanned=true;
    await release;
    globalThis.__lateCacheReply=true;
    return response;
   }
   if(command?.type==='cache.cancelMovePreview'){
    const response=await original(event,command);
    globalThis.__cancelledCacheRequest=command.requestId;
    releasePreview?.();
    return response;
   }
   return original(event,command);
  });
 });
 await choose(target);
 await button(cachePanel(),'更改缓存目录').click();
 const precheck=page.getByRole('dialog',{name:'移动媒体缓存',exact:true});
 await precheck.getByRole('progressbar',{name:'缓存核对进度'}).waitFor();
 await waitFor(()=>desktop.evaluate(()=>Boolean(globalThis.__previewScanned)));
 await page.screenshot({path:path.join(qaRoot,'cache-precheck.png')});
 await button(precheck,'取消核对').click();
 await precheck.waitFor({state:'hidden'});
 await waitFor(()=>desktop.evaluate(()=>Boolean(globalThis.__lateCacheReply)));
 await page.waitForTimeout(160);
 assert.equal(await precheck.count(),0);
 assert(await desktop.evaluate(()=>Boolean(globalThis.__cancelledCacheRequest)));
 assert.equal((await command({type:'cache.settings'})).directory,source);
 await assert.rejects(stat(target),{code:'ENOENT'});
 pass('选目录后立即显示核对弹窗，可取消；晚到的核对结果不会弹出确认或创建目录');
 await confirmCache(target);
 await cacheProgress().getByRole('progressbar',{name:'迁移总进度'}).waitFor();
 await waitFor(async()=>{
  const files=await readdir(target).catch(()=>[]);
  return files.some(name=>name.endsWith('.part'));
 });
 assert.equal((await command({type:'cache.settings'})).directory,source);
 await killCore();
 await reopen();
 assert.equal((await command({type:'cache.settings'})).directory,source);
 assert.equal((await command({type:'cache.settings'})).retryDirectory,target);
 assert.equal((await stat(path.join(source,clip))).size,32*1024*1024);
 pass('复制阶段强制终止核心进程，重启仍使用原缓存，设置可重试上次目标');
 await general();await confirmCache(target,true);
 const jobId=await waitFor(async()=>(await command({type:'cache.settings'})).taskId);
 await cacheProgress().getByRole('progressbar',{name:'图片',exact:true}).waitFor();
 await cacheProgress().getByRole('progressbar',{name:'视频',exact:true}).waitFor();
 await cacheProgress().getByText('迁移期间请勿退出 Lumina 或断开磁盘。',{exact:true}).waitFor();
 await page.screenshot({path:path.join(qaRoot,'cache-progress.png')});
 const beforeKill=await waitFor(async()=>{
  const job=await result(jobId);
  return job.committed?job:null;
 });
 const left=(await readdir(source)).filter(name=>names.includes(name));
 assert(beforeKill.active&&left.length>0,'必须在切换后清理旧目录的过程中终止');
 await killCore();await reopen();
 const migrated=await done(jobId);
 assert.equal(migrated.status,'completed');
 assert.equal((await command({type:'cache.settings'})).directory,target);
 assert.equal((await stat(path.join(target,clip))).size,32*1024*1024);
 assert((await readdir(source)).every(name=>!names.includes(name)&&name!==clip));
 const groups=JSON.parse(migrated.payloadJson).cleanupGroups;
 assert.deepEqual(groups,{photo:{processed:224,total:224},video:{processed:1,total:1}});
 pass('恢复时分别显示图片、视频进度。切换后强制终止核心，重启自动清理旧副本并保留新缓存');

 const photos=path.join(qaRoot,'fixture-photos'),password='local-qa-2411';
 await mkdir(photos);
 const file=path.join(photos,'sample.jpg');
 const original=await sharp({create:{width:200,height:140,channels:3,background:'#4673b2'}}).jpeg().toBuffer();
 await writeFile(file,original);
 await command({type:'roots.addAndScan',absolutePath:photos});
 const [media]=await command({type:'media.list'});
 await waitFor(async()=>!(await command({type:'tasks.list'})).some(task=>['queued','running'].includes(task.status)));
 await command({type:'security.setup',username:'isolatedadmin',displayName:'测试管理员',password});
 const prepared=await command({type:'vault.prepare',password,directory:path.join(qaRoot,'first-vault')});
 await command({type:'vault.confirm',recoveryCode:prepared.recoveryCode});
 const imported=await command({type:'vault.import',mediaIds:[media.id],confirm:true});
 assert.equal((await done(imported.id)).status,'completed');
 await command({type:'vault.lock'});
 await page.evaluate(()=>window.dispatchEvent(new Event('lumina-security-refresh')));
 await general();
 const dataPanel=page.getByRole('region',{name:'数据迁移',exact:true});
 await button(dataPanel,'保险库存储目录').click();
 const vault=page.getByRole('dialog',{name:'保险库存储目录',exact:true});
 await vault.getByLabel('当前管理员密码').fill(password);
 await button(vault,'验证并解锁').click();
 const vaultTarget=path.join(qaRoot,'new-vault');
 await choose(vaultTarget);
 await button(vault,'迁移保险库目录').click();
 const confirm=page.getByRole('dialog',{name:'迁移保险库目录',exact:true});
 assert.equal(await confirm.getByLabel('目标目录或文件').inputValue(),vaultTarget);
 await page.screenshot({path:path.join(qaRoot,'vault-confirm.png')});
 await button(confirm,'开始迁移').click();
 const progress=page.getByRole('dialog',{name:'保险库迁移进度',exact:true});
 await progress.getByText('保险库目录已迁移。',{exact:true}).waitFor();
 await button(progress,'关闭').click();
 assert.equal(await vault.getByLabel('当前保险库存储目录').inputValue(),vaultTarget);
 await vault.getByLabel('当前管理员密码').fill(password);
 await button(vault,'验证并解锁').click();
 await waitFor(async()=>(await command({type:'vault.status'})).unlocked);
 const {items:[item]}=await command({type:'vault.items',limit:50,offset:0});
 const restored=await command({type:'vault.restore',ids:[item.id],confirm:true});
 assert.equal((await done(restored.id)).status,'completed');
 assert.deepEqual(await readFile(file),original);
 pass('从常规设置直接移动保险库，解锁后可读取并还原原件，逐字节一致');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,errors},null,2));
}catch(error){
 await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});
 throw error;
}finally{clearTimeout(timeout);await desktop.close().catch(()=>{});}

