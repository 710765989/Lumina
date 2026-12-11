import {afterEach,beforeEach,expect,it} from 'vitest';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,closeDatabase,addLibraryRoot,type LuminaDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';

let temp:string,db:LuminaDatabase,service:LibraryService,album:any,other:any,ids:string[];
const command=(input:unknown):Promise<any>=>service.handle(input);
beforeEach(async()=>{
 temp=await mkdtemp(path.join(os.tmpdir(),'lumina-album-reveal-'));const root=path.join(temp,'absent-fixture-files');await mkdir(root);
 db=openDatabase(path.join(temp,'library.db'));addLibraryRoot(db,root);service=new LibraryService(db);
 ids=Array.from({length:1200},(_,i)=>'media-'+String(i).padStart(4,'0'));
 db.transaction(()=>{for(let i=0;i<ids.length;i++)db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,captured_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?,?)").run(ids[i],path.join(root,`file-${i}.jpg`),'Name-'+String(Math.floor(i/3)).padStart(4,'0')+'.jpg',i%13,1000+Math.floor(i/2),i%2?null:2000+i,'fp-'+i);})();
 album=await command({type:'albums.edit',name:'定位相册'});other=await command({type:'albums.edit',name:'独立相册'});
 for(let at=0;at<ids.length;at+=500)await command({type:'albums.addMedia',id:album.id,mediaIds:ids.slice(at,at+500)});
 await command({type:'albums.addMedia',id:other.id,mediaIds:[ids[0]]});
});
afterEach(async()=>{service.close();closeDatabase(db);await rm(temp,{recursive:true,force:true,maxRetries:4});});

it('looks up album references without decoding, updating metadata or touching absent media files',async()=>{
 const before=db.prepare('SELECT * FROM media_details').all();
 expect((await command({type:'media.albums',id:ids[0]})).map((row:any)=>row.id).sort()).toEqual([album.id,other.id].sort());
 expect(db.prepare('SELECT * FROM media_details').all()).toEqual(before);
});

it('reads only a bounded target window with consistent tie-breaking for every sort and direction',async()=>{
 for(const sortBy of ['fileTime','capturedAt','name','size'])for(const sort of ['asc','desc']){
  const order=await command({type:'media.playlist',source:{scope:'album',id:album.id,sortBy,sort}});
  for(const rank of [0,601,1199]){const id=order[rank],result=await command({type:'albums.reveal',id:album.id,mediaId:id,sortBy,sort});
   expect(result.found).toBe(true);expect(result.offset).toBe(Math.max(0,rank-60));expect(result.items.map((row:any)=>row.id)).toEqual(order.slice(result.offset,result.offset+200));expect(result.hasMore).toBe(result.offset+200<order.length);
  }
 }
});

it('honors hidden media and smart rules and returns no unrelated target',async()=>{
 const tag=await command({type:'tags.create',name:'定位标签'});
 db.transaction(()=>{for(const id of ids.slice(0,320))db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)').run(id,tag.id);})();
 const rule={relation:'AND',tags:[tag.id],notTags:[],excludedMediaIds:[ids[1]]},plan=await command({type:'smart.preview',rule}),smart=await command({type:'smart.save',name:'智能定位',rule,revision:plan.revision});
 await command({type:'media.hide',id:ids[2]});
 for(const id of [ids[1],ids[2],ids[500]])expect((await command({type:'albums.reveal',id:smart.id,mediaId:id})).found).toBe(false);
 const result=await command({type:'albums.reveal',id:smart.id,mediaId:ids[280],sortBy:'name',sort:'asc'});expect(result.items.some((row:any)=>row.id===ids[280])).toBe(true);expect(result.items.some((row:any)=>row.id===ids[2])).toBe(false);
});

it('uses a member’s scoped connection for references and target location',async()=>{
 await command({type:'security.setup',username:'admin',displayName:'管理员',password:'password-123'});
 const user=await command({type:'security.create',username:'member',displayName:'成员',password:'password-123',albumAccessMode:'selected'});
 const saved=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id);
 await command({type:'security.update',id:user.id,enabled:true,role:'member',displayName:'成员',permissions:saved.permissions,albumAccessMode:'selected',albumRules:[{albumId:other.id,view:true,export:false}]});
 await command({type:'security.logout'});await command({type:'security.login',username:'member',password:'password-123'});
 expect((await command({type:'media.albums',id:ids[0]})).map((row:any)=>row.id)).toEqual([other.id]);
 const result=await command({type:'albums.reveal',id:other.id,mediaId:ids[0]});expect(result.items.map((row:any)=>row.id)).toEqual([ids[0]]);
 expect((await command({type:'albums.reveal',id:other.id,mediaId:ids[500]})).found).toBe(false);
 await expect(command({type:'albums.reveal',id:album.id,mediaId:ids[0]})).rejects.toThrow();
});
