import {afterEach,expect,it} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,createTag,addTagReference,setTagParents,createAlbum,type LuminaDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';
let db:LuminaDatabase,service:LibraryService;
afterEach(()=>{service?.close();if(db?.open)db.close();});
it('hides a tag and every shared descendant without hiding media or changing album membership',async()=>{
 db=openDatabase(':memory:');service=new LibraryService(db,undefined,{maintenanceOnly:true});
 const parent=createTag(db,'parent'),child=createTag(db,'child'),other=createTag(db,'other'),grandchild=createTag(db,'grandchild');
 setTagParents(db,child,[parent]);addTagReference(db,child,other);setTagParents(db,grandchild,[child]);
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('photo','F:/test.jpg','test.jpg','photo',1,1,'fp')").run();
 db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)').run('photo',child);
 const album=createAlbum(db,'existing-album');db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,'photo');
 const command=(input:unknown)=>service.handle(input) as Promise<any>;
 expect(await command({type:'tags.list'})).toHaveLength(4);
 await command({type:'tags.setCatalogHidden',id:parent,hidden:true});
 expect((await command({type:'tags.list'})).map((row:any)=>row.id)).toEqual([other]);
 expect(await command({type:'tags.recent'})).toEqual([]);
 const hidden=await command({type:'tags.list',includeHidden:true});
 expect(hidden.find((row:any)=>row.id===parent)).toMatchObject({catalogHidden:true,catalogHiddenDirect:true});
 expect(hidden.find((row:any)=>row.id===child)).toMatchObject({catalogHidden:true,catalogHiddenDirect:false});
 expect(await command({type:'media.list'})).toHaveLength(1);expect(await command({type:'albums.media',id:album.id})).toHaveLength(1);
 await command({type:'tags.setCatalogHidden',id:child,hidden:true});await command({type:'tags.setCatalogHidden',id:parent,hidden:false});
 expect((await command({type:'tags.list'})).map((row:any)=>row.id).sort()).toEqual([parent,other].sort());
 await command({type:'tags.setCatalogHidden',id:child,hidden:false});expect(await command({type:'tags.list'})).toHaveLength(4);
});

it('persists catalog hiding after restart and excludes inherited hidden tags from member suggestions without hiding their media',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-tag-catalog-'));
 try{
  db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,undefined,{maintenanceOnly:true});const command=(input:unknown)=>service.handle(input) as Promise<any>;
  const parent=createTag(db,'private-parent'),child=createTag(db,'private-child'),visible=createTag(db,'visible');setTagParents(db,child,[parent]);
  db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('m','F:/fixture.jpg','fixture.jpg','photo',1,1,'fp')").run();
  for(const id of [child,visible])db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)').run('m',id);
  await command({type:'tags.setCatalogHidden',id:parent,hidden:true});service.close();db.close();db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,undefined,{maintenanceOnly:true});
  expect((await command({type:'tags.list'})).map((row:any)=>row.id)).toEqual([visible]);
  await command({type:'security.setup',username:'admin',password:'password-123'});await command({type:'security.create',username:'member',password:'password-123'});await command({type:'security.login',username:'member',password:'password-123'});
  expect((await command({type:'tags.list'})).map((row:any)=>row.id)).toEqual([visible]);expect((await command({type:'tags.recent'})).map((row:any)=>row.id)).toEqual([visible]);
  expect(await command({type:'media.list'})).toHaveLength(1);await expect(command({type:'tags.list',includeHidden:true})).rejects.toThrow(/管理员|权限/);await expect(command({type:'tags.setCatalogHidden',id:parent,hidden:false})).rejects.toThrow(/管理员|权限/);
 }finally{service.close();if(db.open)db.close();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
});
