import {it,expect,vi} from 'vitest';
import {mkdtemp,mkdir,writeFile,stat,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {openDatabase,closeDatabase,addLibraryRoot,refreshMediaStats} from '@lumina/storage';
import {OrganizationService} from '../packages/core/src/organization-service.js';

it.runIf(Boolean(process.env.LUMINA_TRASH_BATCH_BENCHMARK))('profiles a persisted large delete job with unrelated media and tag hierarchies',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-trash-batch-benchmark-')),db=openDatabase(path.join(root,'test.db'));
 const files=300,indexed=10000,tags=1000,ids:string[]=[],bytes=Buffer.alloc(32*1024,61);addLibraryRoot(db,root,'隔离测试');
 try{
  db.transaction(()=>{
   const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)");
   for(let n=0;n<indexed;n++)insert.run('virtual-'+n,path.join(root,'virtual-'+n+'.jpg'),'virtual-'+n+'.jpg',1,1,'virtual-'+n);
   const tag=db.prepare('INSERT INTO tags(id,name) VALUES(?,?)'),edge=db.prepare('INSERT INTO tag_edges(parent_id,child_id) VALUES(?,?)');
   for(let n=0;n<tags;n++)tag.run('tag-'+n,'标签-'+n);
   for(let n=200;n<tags;n++){edge.run('tag-'+(n-200),'tag-'+n);edge.run('tag-'+(Math.floor(n/200)*200-200+(n+1)%200),'tag-'+n);}
  })();
  for(let n=0;n<files;n++){const id='real-'+n,file=path.join(root,id+'.jpg');await writeFile(file,bytes);const info=await stat(file);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,file,id+'.jpg',info.size,info.mtimeMs,id);db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)').run(id,'tag-999');ids.push(id);}
  refreshMediaStats(db);
  const profile:Record<string,{calls:number;ms:number}>={},prepare=db.prepare.bind(db);
  const spy=vi.spyOn(db,'prepare').mockImplementation((sql:string)=>{
   const category=sql.includes('AS total_size_bytes')?'fullStats':sql.includes('t.english_name AS englishName')&&sql.includes('media_tags')?'mediaTags':sql.startsWith('UPDATE trash_entries')?'trashUpdate':sql.startsWith('INSERT INTO trash_entries')?'trashInsert':sql.includes('job_items')?'jobItems':'other';
   const began=performance.now(),statement=prepare(sql);(profile.prepare??={calls:0,ms:0}).calls++;profile.prepare.ms+=performance.now()-began;
   return new Proxy(statement,{get(target,key){const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;if(!['run','get','all'].includes(String(key)))return value.bind(target);return (...args:unknown[])=>{const began=performance.now();try{return value.apply(target,args);}finally{const row=profile[category]??={calls:0,ms:0};row.calls++;row.ms+=performance.now()-began;}};}});
  });
  let notifications=0;const service=new OrganizationService(db,undefined,()=>notifications++),began=performance.now(),job=await service.handle({type:'jobs.start',kind:'delete',deleteMode:'software',mediaIds:ids}) as {id:string};
  const deadline=Date.now()+90000;
  while(service.jobs.isActive(job.id)){if(Date.now()>deadline)throw Error('任务超时');await new Promise(resolve=>setTimeout(resolve,10));}
  const milliseconds=performance.now()-began;spy.mockRestore();const result=service.jobs.result(job.id);
  expect(result.status).toBe('completed');expect(result.processed).toBe(files);expect(service.recycle.stats().total).toBe(files);
  const report={synthetic:true,files,indexed,tags,milliseconds,notifications,profile,note:'Synthetic file-backed database; 300 small real files, 10000 unrelated rows, 1000 multi-parent tags. No user data or UI.'};
  await writeFile(process.env.LUMINA_TRASH_BATCH_BENCHMARK!,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{closeDatabase(db);await rm(root,{recursive:true,force:true,maxRetries:4});}
},120000);
