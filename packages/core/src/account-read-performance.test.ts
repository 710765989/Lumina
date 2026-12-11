import {it,expect} from 'vitest';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {performance} from 'node:perf_hooks';
import {openDatabase,mediaCardTags,rawMedia} from '@lumina/storage';
import {AccountReader} from './account-reader.js';

it('keeps member thumbnail authorization and batched tags fast with a large indexed album catalog',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-account-read-bench-')),db=openDatabase(path.join(root,'library.db'));let reader:AccountReader|undefined;
 try{
  db.transaction(()=>{
   db.prepare("INSERT INTO accounts(id,username,role,password_hash,permissions_json) VALUES('reader','user4','member','not-used','{}')").run();
   const media=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1024,1,'fp')"),album=db.prepare('INSERT INTO albums(id,name) VALUES(?,?)'),member=db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)'),tag=db.prepare('INSERT INTO tags(id,name) VALUES(?,?)'),edge=db.prepare('INSERT INTO tag_edges(parent_id,child_id) VALUES(?,?)'),link=db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)');
   for(let i=0;i<240;i++){tag.run('tag'+i,'tag'+i);if(i%8)edge.run('tag'+(i-1),'tag'+i);}
   for(let i=0;i<800;i++)album.run('album'+i,'album'+i);
   for(let i=0;i<12000;i++){media.run('media'+i,path.join(root,'photo'+i+'.jpg'),'photo'+i+'.jpg');member.run('album'+(i%800),'media'+i);member.run('album'+((i+1)%800),'media'+i);link.run('media'+i,'tag'+(i%240));}
  })();
  const began=performance.now();reader=new AccountReader(db,'reader');const buildMs=performance.now()-began;
  const ids=Array.from({length:40},(_,i)=>'media'+i),timings:Record<string,number>={buildMs};
  for(const [name,work] of Object.entries({authorize:()=>ids.forEach(id=>expect(reader!.visible(id)).toBe(true)),raw:()=>ids.forEach(id=>expect(rawMedia(reader!.db,id)?.id).toBe(id)),tags:()=>expect(Object.keys(mediaCardTags(reader!.db,ids))).toHaveLength(40),playback:()=>expect(reader!.read({type:'media.playbackItems',mediaIds:ids}).value).toHaveLength(40)})){
   const start=performance.now();work();timings[name]=performance.now()-start;
  }
  const evidence=process.env.LUMINA_ACCOUNT_READ_BENCHMARK;if(evidence){await mkdir(path.dirname(evidence),{recursive:true});await writeFile(evidence,JSON.stringify({timings},null,2));}console.log(JSON.stringify({accountReadBenchmark:timings}));
 }finally{reader?.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
},120000);
