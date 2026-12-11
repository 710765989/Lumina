import {it,expect,vi} from 'vitest';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {openDatabase,searchMedia,searchMediaStats,searchPlaybackIds,mediaTimeline,hideMedia,setMediaTags,addLibraryRoot,type LuminaDatabase} from '@lumina/storage';
import {AccountReader} from './account-reader.js';

it('reads successive smart-album pages, counts and viewer order without repeating the rule match',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-smart-read-')),db=openDatabase(path.join(root,'library.db'));let reader:AccountReader|undefined;
 try{
  db.transaction(()=>{
   db.prepare("INSERT INTO accounts(id,username,role,password_hash,permissions_json) VALUES('reader','user4','member','unused','{}')").run();
   const tag=db.prepare('INSERT INTO tags(id,name) VALUES(?,?)'),edge=db.prepare('INSERT INTO tag_edges(parent_id,child_id) VALUES(?,?)');
   for(let i=0;i<240;i++){tag.run('tag'+i,'tag'+i);if(i%8)edge.run('tag'+(i-1),'tag'+i);}
   db.exec(`WITH RECURSIVE sequence(n) AS(SELECT 0 UNION ALL SELECT n+1 FROM sequence WHERE n<11999)
    INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) SELECT 'media'||n,'F:/isolated-smart/'||n||'.jpg',n||'.jpg','photo',1024,n+1,'fp' FROM sequence;
    INSERT INTO media_tags(media_id,tag_id) SELECT id,'tag'||(CAST(substr(id,6) AS INTEGER)%240) FROM media;`);
   db.prepare("INSERT INTO albums(id,name) VALUES('smart','smart')").run();db.prepare("INSERT INTO smart_albums(album_id,rule_json) VALUES('smart',?)").run(JSON.stringify({relation:'OR',tags:Array.from({length:30},(_,i)=>'tag'+i*8),notTags:[],excludedMediaIds:[]}));
  })();
  reader=new AccountReader(db,'reader');const timings:Record<string,Record<string,number>>={};
  for(const [name,source] of [['administrator',db],['member',reader.db]] as const){const values:Record<string,number>={};timings[name]=values;
   const page=(offset:number)=>searchMedia(source,'',{albumId:'smart',limit:200,offset,sortBy:'fileTime',sort:'desc'});
   const began=performance.now(),first=page(0);values.firstPageMs=performance.now()-began;expect(first).toHaveLength(200);
   const next=performance.now(),second=page(200);values.nextPageMs=performance.now()-next;expect(second).toHaveLength(200);expect(second.some(row=>first.some(item=>item.id===row.id))).toBe(false);
   const count=performance.now();expect(searchMediaStats(source,'',{albumId:'smart'})).toMatchObject({total:12000});values.statsMs=performance.now()-count;
   const order=performance.now();expect(searchPlaybackIds(source,'',{albumId:'smart'})).toHaveLength(12000);values.playlistMs=performance.now()-order;
   const queries=vi.spyOn(source,'prepare'),exec=vi.spyOn(source,'exec');page(0);searchMediaStats(source,'',{albumId:'smart'});expect(queries.mock.calls.some(([sql])=>String(sql).includes('INSERT INTO temp.lumina_smart_album_members'))).toBe(false);expect(exec).not.toHaveBeenCalled();queries.mockRestore();exec.mockRestore();
  }
  const output=process.env.LUMINA_SMART_READ_BENCHMARK;if(output){await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify({timings},null,2));}console.log(JSON.stringify({smartAlbumReadBenchmark:timings}));
 }finally{reader?.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
},120000);

it('invalidates smart candidates on edits and keeps filters, exclusions, visibility and account scopes isolated',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-smart-scope-')),db=openDatabase(path.join(root,'library.db'));let reader:AccountReader|undefined;
 try{
  db.transaction(()=>{
   db.exec("INSERT INTO tags(id,name) VALUES('parent','parent'),('child','child'),('other','other'),('blocked','blocked');INSERT INTO tag_edges(parent_id,child_id) VALUES('parent','child');INSERT INTO albums(id,name) VALUES('and','and'),('or','or');");
   const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',100,?,'fp')");for(let i=0;i<6;i++)insert.run('m'+i,path.join(root,i%2?'odd'+i+'.png':'even'+i+'.jpg'),i%2?'odd'+i+'.png':'even'+i+'.jpg',i+1);
   db.exec("INSERT INTO media_tags(media_id,tag_id) VALUES('m0','child'),('m0','other'),('m1','child'),('m2','other'),('m3','child'),('m3','other'),('m3','blocked'),('m4','child'),('m4','other'),('m5','child'),('m5','other')");
   const rule={relation:'AND',tags:['parent','other'],notTags:['blocked'],excludedMediaIds:['m4']};db.prepare("INSERT INTO smart_albums(album_id,rule_json) VALUES('and',?),('or',?)").run(JSON.stringify(rule),JSON.stringify({...rule,relation:'OR'}));
  })();
  const ids=(source:LuminaDatabase,albumId='and',extra:any={})=>searchMedia(source,'',{albumId,sort:'asc',sortBy:'fileTime',...extra}).map(row=>row.id);
  expect(ids(db)).toEqual(['m0','m5']);expect(searchMediaStats(db,'',{albumId:'and'})).toMatchObject({total:2});expect(ids(db,'and',{extensions:['jpg']})).toEqual(['m0']);expect(ids(db,'and',{fileNames:['odd']})).toEqual(['m5']);expect(ids(db,'and',{timeFromMs:3})).toEqual(['m5']);expect(mediaTimeline(db,'',{albumId:'and'}).reduce((sum,row)=>sum+row.count,0)).toBe(2);
  expect(ids(db,'or')).toEqual(['m0','m1','m2','m5']);expect(ids(db)).toEqual(['m0','m5']);
  hideMedia(db,'m0');expect(ids(db)).toEqual(['m5']);expect(ids(db,'and',{hiddenOnly:true})).toEqual(['m0']);expect(ids(db,'and',{includeHidden:true})).toEqual(['m0','m5']);
  setMediaTags(db,'m1',['child','other']);expect(ids(db)).toEqual(['m1','m5']);
  db.prepare("INSERT INTO accounts(id,username,role,password_hash,permissions_json) VALUES('member','user4','member','unused','{}')").run();db.prepare("INSERT INTO settings(key,value_json) VALUES('security-album-access:member',?)").run(JSON.stringify({mode:'selected',navigationIds:[]}));db.prepare("INSERT INTO account_album_acl VALUES('member','and',1,0)").run();reader=new AccountReader(db,'member');expect(ids(reader.db)).toEqual(['m1','m5']);expect(reader.db.pragma('query_only',{simple:true})).toBe(1);expect(()=>reader!.db.prepare('DELETE FROM main.media').run()).toThrow();
  db.prepare("UPDATE account_album_acl SET can_view=0 WHERE account_id='member'").run();db.prepare("UPDATE accounts SET policy_version=policy_version+1 WHERE id='member'").run();reader.refresh();expect(ids(reader.db)).toEqual([]);expect(ids(db)).toEqual(['m1','m5']);
  const library=addLibraryRoot(db,root);db.prepare('UPDATE library_roots SET enabled=0 WHERE id=?').run(library.id);expect(ids(db)).toEqual([]);db.prepare('UPDATE library_roots SET enabled=1 WHERE id=?').run(library.id);expect(ids(db)).toEqual(['m1','m5']);
  db.prepare("UPDATE smart_albums SET rule_json=? WHERE album_id='and'").run(JSON.stringify({relation:'AND',tags:['blocked'],notTags:[],excludedMediaIds:[]}));expect(ids(db)).toEqual(['m3']);
 }finally{reader?.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
});
