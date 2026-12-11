import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,utimes,unlink,rmdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{_electron:electron}=require(process.env.LUMINA_PLAYWRIGHT_PATH||'playwright');
const executable=path.resolve(process.argv[2]),qaRoot=path.resolve(process.env.LUMINA_QA_ROOT||'tmp/qa',`startup-lock-exe-${Date.now()}`),checks=[];
const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
let desktop;
async function until(check){const began=Date.now();while(!await check()){if(Date.now()-began>30000)throw Error('等待启动验收超时');await new Promise(resolve=>setTimeout(resolve,80));}}
async function launch(name){const userData=path.join(qaRoot,name),env={...process.env,LUMINA_TEST_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE;desktop=await electron.launch({executablePath:executable,args:[`--user-data-dir=${userData}`],env,timeout:20000});assert.equal(path.resolve(await desktop.evaluate(({app})=>app.getPath('userData'))),userData);assert.equal(await desktop.evaluate(({app})=>app.getVersion()),version);return userData;}
async function ready(){let page;await until(async()=>{page=desktop.windows().find(window=>window.url().includes('/renderer/index.html'));return page&&await page.locator('.app-header').count()&&await page.evaluate(()=>document.documentElement.dataset.startup==='ready');});assert.equal((await page.evaluate(()=>window.lumina.command({type:'health'}))).mediaCount,0);return page;}
async function seed(name,old){const file=path.join(qaRoot,name,'data','.lumina-core-lock','owner.json');await mkdir(path.dirname(file),{recursive:true});await writeFile(file,JSON.stringify({pid:process.pid,token:randomUUID()}));if(old)await utimes(file,new Date(0),new Date(0));return file;}
async function close(){await desktop?.close().catch(()=>{});desktop=undefined;}
const timer=setTimeout(()=>void close(),120000),pass=name=>{checks.push(name);console.log('PASS '+name);};
try{
 const stale=await seed('stale-pid',true);await launch('stale-pid');await ready();assert.match(JSON.parse(await readFile(stale,'utf8')).identity,/^windows:/u);assert.doesNotThrow(()=>process.kill(process.pid,0));pass('旧锁PID被存活的其他进程复用时自动恢复，不结束该进程、不修改图库');await close();
 await launch('stale-pid');await ready();pass('恢复后的新格式锁可正常重启');await close();
 const live=await seed('living-owner',false),original=await readFile(live,'utf8');const userData=await launch('living-owner');let startup;await until(async()=>{startup=desktop.windows().find(window=>window.url().startsWith('data:text/html'));return startup&&await startup.locator('body.error').count();});
 const hint=await startup.locator('#hint').innerText();assert(hint.includes('其他 Lumina'));assert(!/Error invoking|core host exited|^Error:/u.test(hint));assert.equal(await readFile(live,'utf8'),original);await startup.screenshot({path:path.join(qaRoot,'startup-blocked.png')});pass('真实存活锁仍被保护，启动框显示具体中文占用原因');
 await unlink(live);await rmdir(path.dirname(live));await startup.getByRole('button',{name:'重试',exact:true}).click();const main=await ready();assert.equal(startup.isClosed(),true);await main.screenshot({path:path.join(qaRoot,'startup-recovered.png')});const log=await readFile(path.join(userData,'lumina-main.log'),'utf8');assert.equal(log.split('\n').filter(line=>line.includes('start core packaged=')).length,2);pass('占用解除后点击重试即可完成首次初始化，无需退出重开');
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,localOnly:true,realUserDatabaseAccessed:false,checks},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);for(const [index,page] of (desktop?.windows()??[]).entries())await page.screenshot({path:path.join(qaRoot,`failure-${index}.png`)}).catch(()=>{});throw error;}finally{clearTimeout(timer);await close();}
