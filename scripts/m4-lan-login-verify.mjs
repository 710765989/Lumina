import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const {desktop,page,qaRoot,command,errors}=await launchIsolated(process.argv[2],'m4-lan-login');
const checks=[],timer=setTimeout(()=>void desktop.close(),120000),password='isolated-password-456';
const pass=name=>{checks.push(name);console.log('PASS '+name);};
async function until(check){const began=Date.now();while(!await check()){if(Date.now()-began>30000)throw Error('等待隔离验收状态超时');await new Promise(resolve=>setTimeout(resolve,80));}}
let phone;
try{
 const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),version);
 await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});
 const root=path.join(qaRoot,'photos');await mkdir(root,{recursive:true});
 for(let i=0;i<3;i++)await sharp({create:{width:320,height:240,channels:3,background:i?'#78a1ba':'#d8a36f'}}).jpeg().toFile(path.join(root,`photo-${i}.jpg`));
 await command({type:'roots.configure',absolutePath:root,label:'隔离测试',autoAlbums:false,hierarchy:false,rules:[]});
 await until(async()=>(await command({type:'media.list',limit:10})).length===3);
 const media=await command({type:'media.list',limit:10}),allowed=await command({type:'albums.create',name:'手机可见相册'}),blocked=await command({type:'albums.create',name:'不允许查看'});
 await command({type:'albums.addMedia',id:allowed.id,mediaIds:[media[0].id]});
 await command({type:'albums.addMedia',id:blocked.id,mediaIds:media.slice(1).map(row=>row.id)});
 await until(async()=>!(await command({type:'tasks.list'})).some(row=>['queued','running'].includes(row.status)));
 // Renderer thumbnail work can start just after a task snapshot. Retry only
 // the explicit busy boundary rather than racing account setup.
 await until(async()=>{try{await command({type:'security.setup',username:'admin',password});return true;}catch(error){if(String(error).includes('等待当前任务'))return false;throw error;}});
 const user=await command({type:'security.create',username:'phone-user',displayName:'手机测试账号',password,albumAccessMode:'selected'});
 const current=(await command({type:'security.accounts'})).items.find(row=>row.id===user.id);
 await command({...current,type:'security.update',albumRules:[{albumId:allowed.id,view:true,export:false}]});
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const state=await command({type:'lan.start',address:'127.0.0.1',port});
 const window=desktop.waitForEvent('window');
 await desktop.evaluate(async({BrowserWindow},url)=>{const win=new BrowserWindow({width:390,height:844,show:true,webPreferences:{nodeIntegration:false,contextIsolation:true}});await win.loadURL(url);},state.url);
 phone=await window;phone.setDefaultTimeout(15000);phone.on('pageerror',error=>errors.push(error.message));
 await phone.getByRole('button',{name:'账号登录',exact:true}).click();
 await phone.getByLabel('登录账号',{exact:true}).fill('phone-user');
 await phone.getByLabel('密码',{exact:true}).fill('incorrect-password');
 await phone.getByRole('button',{name:'登录并查看',exact:true}).click();
 await phone.getByRole('alert').filter({hasText:'账号或密码错误'}).waitFor();
 assert.equal(await phone.getByRole('alert').filter({hasText:'连接已失效'}).count(),0);pass('错误密码显示原因，不误报连接失效');
 await phone.getByLabel('密码',{exact:true}).fill(password);
 await phone.getByRole('button',{name:'登录并查看',exact:true}).click();
 await phone.locator('.media-card img').waitFor();
 await phone.waitForFunction(()=>[...document.querySelectorAll('.media-card img')].every(image=>image.complete&&image.naturalWidth>0));
 assert.equal(await phone.locator('.media-card').count(),1);
 assert.equal((await command({type:'security.status'})).user.username,'admin');
 assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(await phone.evaluate(id=>fetch(`/api/media/${id}/preview`).then(response=>response.status),media[1].id),404);pass('手机账号仅显示获授权媒体，复用缩略图，电脑仍为管理员');
 await phone.locator('.bottom-tabs').getByRole('button',{name:'相册',exact:true}).click();
 await phone.getByRole('button',{name:/手机可见相册/}).waitFor();
 assert.equal(await phone.getByRole('button',{name:/不允许查看/}).count(),0);
 await phone.screenshot({path:path.join(qaRoot,'mobile-account-albums.png')});pass('相册列表遵守账号授权，小屏不溢出');
 await command({...current,type:'security.update',albumRules:[]});
 await phone.getByRole('button',{name:'刷新',exact:true}).click();
 await phone.getByRole('button',{name:'账号登录',exact:true}).waitFor();pass('权限变化使手机会话失效并返回登录页');
 await phone.getByLabel('密码',{exact:true}).fill(password);
 await phone.getByRole('button',{name:'登录并查看',exact:true}).click();
 await phone.getByRole('heading',{name:'没有匹配的媒体',exact:true}).waitFor();
 assert.equal(await phone.locator('.media-card').count(),0);pass('重新登录不会继承上次账号相册范围');
 await phone.getByRole('button',{name:'退出登录',exact:true}).click();
 await phone.getByRole('button',{name:'账号登录',exact:true}).waitFor();
 assert.equal((await command({type:'lan.status'})).devices.length,0);
 assert.equal((await command({type:'security.status'})).user.username,'admin');pass('断开仅关闭手机会话，释放设备名额');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,version,localOnly:true,realUserDatabaseAccessed:false,checks,errors},null,2));
 console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}catch(error){console.error('QA ROOT '+qaRoot);await (phone??page).screenshot({path:path.join(qaRoot,'failure.png')}).catch(()=>{});throw error;}
finally{clearTimeout(timer);await desktop.close().catch(()=>{});}
