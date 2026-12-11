import {it,expect} from 'vitest';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {openDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';

it('profiles cold and reopened mobile catalogs without reading originals or generating caches',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-lan-performance-')),db=openDatabase(path.join(root,'library.db')),assets=path.join(root,'assets');await mkdir(assets);await writeFile(path.join(assets,'index.html'),'LAN fixture');
 const service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:assets,maintenanceOnly:true});
 try{
  db.transaction(()=>{
   const media=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1024,1,'fp')"),album=db.prepare('INSERT INTO albums(id,name) VALUES(?,?)'),member=db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)'),tag=db.prepare('INSERT INTO tags(id,name) VALUES(?,?)'),edge=db.prepare('INSERT INTO tag_edges(parent_id,child_id) VALUES(?,?)'),link=db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)');
   for(let i=0;i<240;i++){tag.run('tag'+i,'tag'+i);if(i%5)edge.run('tag'+(i-1),'tag'+i);}
   for(let i=0;i<800;i++)album.run('album'+i,'album'+i);
   for(let i=0;i<12000;i++){media.run('media'+i,path.join(root,'absent-'+i+'.jpg'),'photo'+i+'.jpg');member.run('album'+(i%800),'media'+i);link.run('media'+i,'tag'+(i%240));}
  })();
  const url=(await service.lan.start('127.0.0.1',0)).url!,timings:Record<string,number>={};
  for(const run of ['cold','reopened']){
   const code=service.lan.pair('local').pairing!.code,start=performance.now(),paired=await fetch(url+'/api/pair',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({code})});expect(paired.status).toBe(200);const cookie=paired.headers.get('set-cookie')!.split(';')[0]!;timings[run+'LoginMs']=performance.now()-start;
   for(const route of ['media','albums','tags','albums','tags']){const began=performance.now(),response=await fetch(url+'/api/'+route,{headers:{Cookie:cookie}}),data=await response.json();expect(response.status).toBe(200);expect(data.items.length).toBe(route==='media'?60:route==='albums'?800:240);timings[run+'-'+route+(timings[run+'-'+route]===undefined?'':'-warm')]=performance.now()-began;}
   await fetch(url+'/api/logout',{method:'POST',headers:{Origin:url,Cookie:cookie}});
  }
  expect(db.prepare('SELECT COUNT(*) AS n FROM tasks').get()).toEqual({n:0});
  console.log(JSON.stringify({mobileCatalogBenchmark:timings}));
  if(process.env.LUMINA_LAN_BENCHMARK){await mkdir(path.dirname(process.env.LUMINA_LAN_BENCHMARK),{recursive:true});await writeFile(process.env.LUMINA_LAN_BENCHMARK,JSON.stringify({media:12000,albums:800,tags:240,timings},null,2));}
 }finally{service.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});}
},120000);
