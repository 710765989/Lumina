import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp'),ffmpeg=require('../packages/core/node_modules/ffmpeg-static');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m4-text-copy'),checks=[],timer=setTimeout(()=>void desktop.close(),150000);let helper,ready,lines;const queued=[];let waiting;
const pass=name=>{checks.push(name);console.log('PASS '+name);};
const nextLine=()=>queued.length?Promise.resolve(queued.shift()):new Promise((resolve,reject)=>{const timer=setTimeout(()=>{waiting=undefined;reject(Error('剪贴板测试助手超时'));},20000);waiting=line=>{clearTimeout(timer);resolve(line);};});
try{
 const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'files');await mkdir(root);await sharp({create:{width:320,height:240,channels:3,background:'#4c80b2'}}).jpeg().toFile(path.join(root,'copy-photo.jpg'));execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','color=c=blue:s=160x120:r=12','-t','2','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',path.join(root,'copy-video.mp4')],{windowsHide:true,timeout:20000});await command({type:'roots.addAndScan',absolutePath:root});const media=await command({type:'media.list'});
 // Media-copy routing is observed without replacing the system clipboard with files.
 await desktop.evaluate(({ipcMain})=>{const original=ipcMain._invokeHandlers.get('lumina:native');globalThis.__copyActions=[];ipcMain.removeHandler('lumina:native');ipcMain.handle('lumina:native',(event,input)=>{if(['copy','copy-original'].includes(input?.action)){globalThis.__copyActions.push(input);return {ok:true};}return original(event,input);});});
 const snapshot=(await readFile(new URL('./clipboard-verify.ps1',import.meta.url),'utf8')).replace(/\r\n/gu,'\n').split('\ntry {')[0];
 const code=snapshot+`\ntry { while ($line = [Console]::ReadLine()) { $request=$line | ConvertFrom-Json; if($request.action -eq 'restore'){break}; $copyMatches=[System.Windows.Forms.Clipboard]::GetText() -eq [string]$request.text; [Console]::WriteLine((@{matches=[bool]$copyMatches} | ConvertTo-Json -Compress)) } } finally { [System.Windows.Forms.Clipboard]::SetDataObject($snapshot,$true,10,100); [Console]::WriteLine('RESTORED') }`;
 helper=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-STA','-EncodedCommand',Buffer.from(code,'utf16le').toString('base64')],{windowsHide:true,stdio:['pipe','pipe','pipe']});lines=createInterface({input:helper.stdout});lines.on('line',line=>{if(waiting){const resolve=waiting;waiting=undefined;resolve(line);}else queued.push(line);});ready=await nextLine();assert(['READY','SKIP_UNSUPPORTED_CLIPBOARD_SNAPSHOT'].includes(ready),ready);
 const actions=()=>desktop.evaluate(()=>globalThis.__copyActions),textCopy=async(expected,target)=>{
  const before=(await actions()).length;
  if(ready==='READY'){await page.keyboard.press('Control+c');helper.stdin.write(JSON.stringify({action:'verify-text',text:expected})+'\n');assert.equal(JSON.parse(await nextLine()).matches,true);}
  else{const prevented=await target.evaluate(node=>{const event=new KeyboardEvent('keydown',{key:'c',ctrlKey:true,bubbles:true,cancelable:true});node.dispatchEvent(event);return event.defaultPrevented;});assert.equal(prevented,false);}
  assert.equal((await actions()).length,before);
 };
 for(const [name,kind] of [['copy-video.mp4','video'],['copy-photo.jpg','photo']]){
  const item=media.find(row=>row.absolutePath.endsWith(name));await page.locator('.media-card').filter({hasText:name}).dblclick();await page.getByRole('button',{name:'详情',exact:true}).click();const pathRow=page.locator('.viewer-info dd').filter({hasText:item.absolutePath});await pathRow.waitFor();await pathRow.evaluate(node=>{const selection=getSelection();selection.removeAllRanges();const range=document.createRange();range.selectNodeContents(node);selection.addRange(range);});assert.equal(await page.evaluate(()=>getSelection().toString()),item.absolutePath);await textCopy(item.absolutePath,pathRow);pass(kind==='video'?'视频详情选中路径，Ctrl+C复制文字且不调用视频复制':'照片详情选中路径，Ctrl+C复制文字且不调用图片复制');
  const input=page.getByLabel('显示名称',{exact:true});await input.fill('Lumina 测试文本');await input.selectText();await textCopy('Lumina 测试文本',input);pass(kind==='video'?'视频详情输入框保留原生文字复制':'照片详情输入框保留原生文字复制');
  await page.evaluate(()=>{getSelection().removeAllRanges();document.activeElement?.blur();});const before=(await actions()).length;await page.keyboard.press('Control+c');for(let i=0;(await actions()).length===before&&i<50;i++)await new Promise(resolve=>setTimeout(resolve,20));assert.deepEqual((await actions()).at(-1),{action:'copy',mediaIds:[item.id]});assert.equal((await actions()).length,before+1);await page.keyboard.press('Control+Shift+c');for(let i=0;(await actions()).length===before+1&&i<50;i++)await new Promise(resolve=>setTimeout(resolve,20));assert.deepEqual((await actions()).at(-1),{action:'copy-original',mediaIds:[item.id]});pass(kind==='video'?'无文字选区时视频复制和复制原件仍各调用一次':'无文字选区时照片复制和复制原件仍各调用一次');await page.keyboard.press('Escape');
 }
 if(ready==='READY'){helper.stdin.end(JSON.stringify({action:'restore'})+'\n');assert.equal(await nextLine(),'RESTORED');ready='RESTORED';}assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,checks,errors,clipboard:ready,realUserDatabaseAccessed:false,clipboardContentExposed:false},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length,clipboard:ready}));
}catch(error){console.error('QA ROOT '+qaRoot);await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}finally{if(helper&&ready==='READY'&&!helper.stdin.writableEnded)helper.stdin.end(JSON.stringify({action:'restore'})+'\n');lines?.close();clearTimeout(timer);await desktop.close().catch(()=>{});}

