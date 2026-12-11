import {createRequire} from 'node:module';
import {mkdir,writeFile,access} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m3-empty-albums');
const deadline=setTimeout(()=>void desktop.close(),120000),checks=[];
page.setDefaultTimeout(18000);
const navigate=name=>page.locator('.sidebar .nav-item').filter({hasText:name}).click();
const pass=name=>{checks.push(name);console.log('PASS '+name);};
try{
 await command({...(await command({type:'organization.settings'})),type:'organization.configure',watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root);
 for(let i=0;i<7;i++)await sharp({create:{width:240,height:160,channels:3,background:{r:30+i*20,g:100,b:170}}}).jpeg().toFile(path.join(root,`photo-${i}.jpg`));
 await command({type:'roots.addAndScan',absolutePath:root});
 const media=await command({type:'media.list'}),album=await command({type:'albums.edit',name:'移除媒体验收',description:'保留空相册',tagIds:[]});
 await command({type:'albums.addMedia',id:album.id,mediaIds:media.map(row=>row.id)});
 await command({type:'albums.setCover',id:album.id,mediaId:media[0].id});
 await page.keyboard.press('F5');await navigate('相册');
 const card=page.locator(`[data-album-id="${album.id}"]`);
 await card.getByText('7 项',{exact:true}).waitFor();
 await page.waitForFunction(id=>{const img=document.querySelector(`[data-album-id="${id}"] .album-cover img`);return img?.naturalWidth>0;},album.id);
 pass('移除前相册数量及手动封面正常');
 await navigate('图库');
 for(const item of media)await page.locator(`.library-content [data-media-id="${item.id}"]`).click({modifiers:['Control']});
 await page.locator('.library-content .batch-bar').getByRole('button',{name:'删除',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'从图库删除',exact:true});
 await dialog.locator('select').selectOption('index');
 await dialog.getByRole('button',{name:'确认从图库移除',exact:true}).click();await dialog.waitFor({state:'hidden'});
 await page.locator('.library-content').getByText('还没有媒体',{exact:true}).waitFor();await navigate('相册');
 await card.getByText('0 项',{exact:true}).waitFor();await card.getByLabel('相册暂无媒体',{exact:true}).waitFor();
 assert.equal(await card.locator('img,.thumbnail-fallback').count(),0);
 await card.click();await page.getByRole('heading',{name:'相册暂无媒体',exact:true}).waitFor();
 await page.getByRole('button',{name:'返回',exact:true}).click();
 for(const item of media)await access(item.absolutePath);
 pass('全部从图库移除后显示0项和空封面，进入相册为空，原文件保留');
 await page.screenshot({path:path.join(qaRoot,'empty-album.png')});

 // Remove media while the asynchronous album catalog is being read.
 await command({type:'roots.remove',id:(await command({type:'roots.list'}))[0].id});
 const secondRoot=path.join(qaRoot,'second-photos');await mkdir(secondRoot);
 for(let i=0;i<7;i++)await sharp({create:{width:240,height:160,channels:3,background:'#4c81bd'}}).jpeg().toFile(path.join(secondRoot,`second-${i}.jpg`));
 await command({type:'roots.addAndScan',absolutePath:secondRoot});
 const second=await command({type:'media.list'});await command({type:'albums.addMedia',id:album.id,mediaIds:second.map(row=>row.id)});
 await page.keyboard.press('F5');await card.getByText('7 项',{exact:true}).waitFor();
 for(let i=0;i<20;i++)await command({type:'albums.edit',name:`并发刷新-${i}`,description:'',tagIds:[]});
 const inFlight=command({type:'albums.list'});await page.keyboard.press('F5');
 for(const item of second)await command({type:'media.removeFromIndex',id:item.id});
 await inFlight;
 await card.getByText('0 项',{exact:true}).waitFor();await card.getByLabel('相册暂无媒体',{exact:true}).waitFor();
 assert.equal(await card.locator('img,.thumbnail-fallback').count(),0);
 assert.equal((await command({type:'media.stats'})).total,0);
 assert.deepEqual(await command({type:'media.timeline',query:''}),[]);
 pass('相册读取与连续移除并发时仍刷新为0项和空封面，时间轴同步清空');
 await page.screenshot({path:path.join(qaRoot,'delayed-refresh-empty-album.png')});
 assert.deepEqual(errors,[]);await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({qaRoot,checks:checks.length}));
}catch(error){await page.screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});console.error('QA ROOT '+qaRoot);throw error;}
finally{clearTimeout(deadline);await desktop.close();}
