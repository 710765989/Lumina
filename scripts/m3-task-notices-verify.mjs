import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m3-task-notices');const checks=[],pass=name=>{checks.push(name);console.log('PASS '+name);},deadline=setTimeout(()=>void desktop.close(),180000);page.setDefaultTimeout(15000);
async function result(id){const notice=page.locator(`.background-task-notice[data-task-id="${id}"]`);await notice.waitFor();for(let i=0;i<1500;i++){const job=await command({type:'jobs.result',id});if(!job.active&&!['running','queued'].includes(job.status)){assert.equal(job.status,'completed',job.error);break;}await page.waitForTimeout(10);}await notice.filter({hasText:'成功'}).waitFor();assert.equal(await notice.getByRole('button',{name:'查看结果',exact:true}).count(),1);return notice;}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'3.2.16');await command({...await command({type:'organization.settings'}),type:'organization.configure',watch:false});const root=path.join(qaRoot,'photos');await mkdir(root);const bytes=await sharp({create:{width:90,height:70,channels:3,background:'#4288bc'}}).jpeg().toBuffer();for(let i=0;i<3;i++)await writeFile(path.join(root,`photo-${i}.jpg`),bytes);
 // Call the real API directly, without lumina-job-started: the shared task
 // snapshots must discover these jobs rather than relying on a UI wrapper.
 const scan=await command({type:'roots.addAndScan',absolutePath:root});await result(scan.task.id);pass('没有手动广播事件的目录扫描也能被统一发现，完成后有结果通知');const ids=(await command({type:'media.list'})).map(item=>item.id);
 for(const kind of ['tags','duplicates','similar','geo','export','visibility']){
  const request={type:'jobs.start',kind,mediaIds:ids,...(kind==='tags'?{tagName:'通知覆盖测试',tagAction:'add'}:{}),...(kind==='visibility'?{hidden:false}:{}),...(kind==='export'?{directory:path.join(qaRoot,'exports'),naming:'original'}:{})};const job=await command(request);await result(job.id);pass(`${kind} 任务无需调用方广播，也显示正确的完成结果`);
 }
 await page.screenshot({path:path.join(qaRoot,'task-discovery-results.png')});assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version:'3.2.16',localOnly:true,checks,errors},null,2));console.log(JSON.stringify({ok:true,qaRoot,groups:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{clearTimeout(deadline);await desktop.close().catch(()=>{});}
