import {createRequire} from 'node:module';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {launchIsolated} from './electron-test-harness.mjs';
const require=createRequire(import.meta.url),sharp=require('../apps/desktop/node_modules/sharp');
const oldExe=path.resolve(process.argv[2]),newExe=path.resolve(process.argv[3]);
const fixture=await launchIsolated(oldExe,'release-upgrade'),{qaRoot}=fixture,checks=[];
let desktop=fixture.desktop;
const pass=name=>{checks.push(name);console.log('PASS '+name);};
async function state(app,file){return app.evaluate(async({app},file)=>{
 const {createRequire}=process.getBuiltinModule('module'),DB=createRequire(app.getAppPath()+'/package.json')('better-sqlite3'),db=new DB(file,{readonly:true});
 try{return {schema:db.prepare('SELECT MAX(version) AS n FROM schema_migrations').get().n,
  media:db.prepare('SELECT id,absolute_path,fingerprint FROM media ORDER BY id').all(),
  tags:db.prepare('SELECT id,name FROM tags ORDER BY id').all(),
  albums:db.prepare('SELECT album_id,media_id FROM album_media ORDER BY album_id,media_id').all(),
  paths:db.prepare("SELECT 1 FROM sqlite_master WHERE name='media_tag_paths'").get()?db.prepare('SELECT media_id,path_json FROM media_tag_paths ORDER BY path_json').all():[]};
 }finally{db.close();}
},file);}
try{
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'1.0.1');
 const photos=path.join(qaRoot,'photos');await mkdir(photos);await sharp({create:{width:64,height:48,channels:3,background:'#6789ab'}}).jpeg().toFile(path.join(photos,'upgrade.jpg'));
 const command=fixture.command;await command({type:'organization.configure',...await command({type:'organization.settings'}),watch:false});await command({type:'roots.addAndScan',absolutePath:photos});const [media]=await command({type:'media.list'});
 const A=await command({type:'tags.create',name:'Upgrade A'}),B=await command({type:'tags.create',name:'Upgrade B'}),C=await command({type:'tags.create',name:'Upgrade shared',parentIds:[A.id,B.id]});await command({type:'media.addTag',id:media.id,tagName:C.name});
 const album=await command({type:'albums.create',name:'Upgrade album'});await command({type:'albums.addMedia',id:album.id,mediaIds:[media.id]});
 const database=path.join(qaRoot,'user-data/data/lumina.db'),before=await state(desktop,database);assert.equal(before.schema,12);assert.equal(before.media.length,1);await desktop.close();desktop=undefined;pass('真实1.0.1程序创建独立schema12媒体、双父级标签和相册');
 const {_electron:electron}=require(process.env.LUMINA_PLAYWRIGHT_PATH||'playwright'),env={...process.env,LUMINA_TEST_USER_DATA:path.join(qaRoot,'user-data')};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await electron.launch({executablePath:newExe,args:[`--user-data-dir=${env.LUMINA_TEST_USER_DATA}`],env,timeout:30000});
 let page;for(let i=0;i<500&&!page;i++){for(const candidate of desktop.windows())if(await candidate.locator('.app-header').count().catch(()=>0)){page=candidate;break;}if(!page)await new Promise(resolve=>setTimeout(resolve,60));}
 assert(page,'升级后主窗口启动');await page.waitForFunction(()=>document.documentElement.dataset.startup==='ready',{},{timeout:30000});
 assert.equal(await desktop.evaluate(({app})=>app.getVersion()),'2.0.0');assert.equal(path.resolve(await desktop.evaluate(({app})=>app.getPath('userData'))),env.LUMINA_TEST_USER_DATA);
 const after=await state(desktop,database);assert.equal(after.schema,23);for(const key of ['media','tags','albums'])assert.deepEqual(after[key],before[key]);assert.deepEqual(after.paths.map(row=>JSON.parse(row.path_json)),[[A.id,C.id],[B.id,C.id]].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));pass('2.0.0升级到schema23，保留原件索引、相册与标签，两条含糊旧路径均迁移');
 const backups=(await readdir(path.dirname(database))).filter(name=>name.startsWith('lumina.db.pre-m2-')&&name.endsWith('.db'));assert.equal(backups.length,1);assert.equal((await state(desktop,path.join(path.dirname(database),backups[0]))).schema,12);assert.equal((await page.evaluate(()=>window.lumina.command({type:'media.list'}))).length,1);pass('升级自动保存schema12数据库副本，升级后媒体可读取');
 await writeFile(path.join(qaRoot,'checks.json'),JSON.stringify({ok:true,checks,from:'1.0.1',to:'2.0.0',schema:23,realUserDatabaseAccessed:false},null,2));console.log(JSON.stringify({ok:true,qaRoot,checks:checks.length}));
}finally{await desktop?.close().catch(()=>{});}
