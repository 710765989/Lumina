import {afterEach,expect,it,vi} from 'vitest';
import {openDatabase,createAlbum,createTag,albumSummary,reconcileCover,queryRevision,setAlbumHidden,albumPrivacyScope,type LuminaDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';
import {RecycleBin} from './recycle-bin.js';
let db:LuminaDatabase,service:LibraryService;
afterEach(()=>{service?.close();if(db?.open)db.close();vi.restoreAllMocks();});
function setup(){db=openDatabase(':memory:');service=new LibraryService(db,undefined,{maintenanceOnly:true});for(let i=0;i<10;i++)db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',100,?,?)").run('m'+i,'C:/fixtures/m'+i+'.jpg','m'+i+'.jpg',i,'f'+i);}
it('reuses indexed reads for task-only updates but invalidates them for media, tags, and album hiding',async()=>{
 setup();const album=createAlbum(db,'collection');db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,'m1');const first:any=await service.handle({type:'albums.list'});expect(first[0].mediaCount).toBe(1);expect((await service.handle({type:'media.filteredStats',query:''}) as any).total).toBe(10);const revision=queryRevision(db);
 db.prepare("INSERT INTO tasks(id,kind,status,processed,total) VALUES('progress','thumbnail','running',0,100)").run();db.prepare("UPDATE tasks SET processed=10 WHERE id='progress'").run();expect(queryRevision(db)).toBe(revision);expect(await service.handle({type:'albums.list'})).toBe(first);
 db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,'m2');expect((await service.handle({type:'albums.list'}) as any)[0].mediaCount).toBe(2);setAlbumHidden(db,album.id,true,albumPrivacyScope(db,album.id).revision);expect((await service.handle({type:'media.filteredStats',query:''}) as any).total).toBe(8);expect((await service.handle({type:'media.timeline',query:''}) as any).reduce((sum:number,row:any)=>sum+row.count,0)).toBe(8);
 await service.handle({type:'tags.list'});createTag(db,'new tag');expect((await service.handle({type:'tags.list'}) as any).some((row:any)=>row.name==='new tag')).toBe(true);
 setAlbumHidden(db,album.id,false,albumPrivacyScope(db,album.id).revision);expect((await service.handle({type:'media.filteredStats',query:''}) as any).total).toBe(10);
});
it('clears album counts, covers and timeline after every media item is removed from the library',async()=>{
 setup();const album=createAlbum(db,'empty-after-removal');
 for(let i=0;i<10;i++)db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,'m'+i);
 db.prepare("UPDATE albums SET cover_mode='manual',manual_cover_media_id='m9' WHERE id=?").run(album.id);
 const before=await service.handle({type:'albums.list'}) as any[];expect(before[0]).toMatchObject({mediaCount:10,cover:{id:'m9'}});
 await service.handle({type:'media.timeline',query:''});
 for(let i=0;i<10;i++)await service.handle({type:'media.removeFromIndex',id:'m'+i});
 const after=await service.handle({type:'albums.list'}) as any[];
 expect(after).toHaveLength(1);expect(after[0]).toMatchObject({id:album.id,mediaCount:0,sizeBytes:0,manualCoverMediaId:null,cover:null});
 expect(await service.handle({type:'albums.media',id:album.id})).toEqual([]);
 expect(await service.handle({type:'media.timeline',query:''})).toEqual([]);
 expect(await service.handle({type:'media.stats'})).toMatchObject({total:0,photo:0,video:0,totalSizeBytes:0});
 expect(db.prepare('SELECT COUNT(*) AS n FROM media_exclusions').get()).toEqual({n:10});
});
it('does not evaluate a full smart-album media view when no album is hidden or encrypted',async()=>{
 setup();let visits=0;db.function('privacy_probe',()=>{visits++;return 1;});db.exec('DROP VIEW album_private_media;CREATE VIEW album_private_media AS SELECT id FROM media WHERE privacy_probe()=1');const rows=await service.handle({type:'media.list',limit:5}) as any[];expect(rows).toHaveLength(5);expect((await service.handle({type:'media.filteredStats',query:''}) as any).total).toBe(10);expect(visits).toBe(0);
});
it('yields during album reads, retries changed content, and never serves an older visible cover after hiding',async()=>{
 setup();const albums=Array.from({length:12},(_,i)=>createAlbum(db,'collection-'+i));for(const album of albums)db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,'m1');const pending=service.handle({type:'albums.list'});let yielded=false;setImmediate(()=>{yielded=true;setAlbumHidden(db,albums[0]!.id,true,albumPrivacyScope(db,albums[0]!.id).revision);});const result=await pending as any[];expect(yielded).toBe(true);expect(result.find(row=>row.id===albums[0]!.id).hiddenByAlbum).toBe(true);expect(result.every(row=>row.cover===null)).toBe(true);
});
it('skips expiry mutations and cover reconciliation when no trash item is due',async()=>{
 setup();const recycle=new RecycleBin(db);const batch=vi.spyOn(recycle,'batch');const revision=queryRevision(db);expect(recycle.stats()).toMatchObject({total:0,expired:0});expect(await recycle.expired([])).toEqual([]);expect(batch).not.toHaveBeenCalled();expect(queryRevision(db)).toBe(revision);
});

it('matches uncached album summaries and covers after hiding, disabled roots and encrypted album changes',async()=>{
 setup();const ordinary=createAlbum(db,'ordinary'),smart=createAlbum(db,'smart'),encrypted=createAlbum(db,'encrypted'),tag=createTag(db,'private');
 for(let i=0;i<10;i++)db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(ordinary.id,'m'+i);
 for(const id of ['m1','m2','m3'])db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)').run(id,tag);
 db.prepare('INSERT INTO smart_albums(album_id,rule_json) VALUES(?,?)').run(smart.id,JSON.stringify({relation:'AND',tags:[tag],notTags:[],excludedMediaIds:[]}));
 db.prepare('INSERT INTO hidden_media(media_id) VALUES(?)').run('m1');db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(encrypted.id,'m4');db.prepare('INSERT INTO album_privacy(album_id,vault_group_id) VALUES(?,?)').run(encrypted.id,'paused-test');
 db.prepare('INSERT INTO library_roots(id,absolute_path,label,enabled) VALUES(?,?,?,0)').run('disabled','C:/fixtures/m5.jpg','disabled');
 async function compare(){const result=await service.handle({type:'albums.list'}) as any[];expect(result.some(row=>row.id===encrypted.id)).toBe(false);for(const id of [ordinary.id,smart.id]){const row=result.find(row=>row.id===id);expect(row).toMatchObject(albumSummary(db,id));expect(row.cover?.id??null).toBe(reconcileCover(db,id)?.id??null);}return result;}
 let rows=await compare();expect(rows.find(row=>row.id===ordinary.id).mediaCount).toBe(7);expect(rows.find(row=>row.id===smart.id).mediaCount).toBe(2);
 db.prepare('DELETE FROM hidden_media WHERE media_id=?').run('m1');db.prepare("INSERT INTO tag_options(tag_id,blocked) VALUES(?,1) ON CONFLICT(tag_id) DO UPDATE SET blocked=1").run(tag);rows=await compare();expect(rows.find(row=>row.id===smart.id).mediaCount).toBe(0);
 db.prepare('INSERT INTO tag_visibility_exceptions(media_id,tag_id) VALUES(?,?)').run('m2',tag);rows=await compare();expect(rows.find(row=>row.id===smart.id).mediaCount).toBe(1);
});
it('computes library visibility once for an album catalog and reuses it for progress-only updates',async()=>{
 setup();let visits=0;db.function('visibility_probe',()=>{visits++;return 0;});db.exec('DROP VIEW album_private_media;CREATE VIEW album_private_media AS SELECT id FROM media WHERE visibility_probe()=1');
 const encrypted=createAlbum(db,'encrypted');db.prepare('INSERT INTO album_privacy(album_id,vault_group_id) VALUES(?,?)').run(encrypted.id,'paused-test');
 for(let i=0;i<30;i++){const a=createAlbum(db,'ordinary-'+i);db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(a.id,'m1');}
 const first=await service.handle({type:'albums.list'});expect(visits).toBeLessThanOrEqual(10);expect(visits).toBeGreaterThan(0);const previous=visits;
 db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('paused','vault','paused',1)").run();expect(await service.handle({type:'albums.list'})).toBe(first);expect(visits).toBe(previous);
 db.prepare('INSERT INTO hidden_media(media_id) VALUES(?)').run('m1');const updated=await service.handle({type:'albums.list'}) as any[];expect(updated.every(row=>row.cover===null)).toBe(true);
});

it('reuses warm filmstrip queries after close/reopen and invalidates immediately for visibility changes',async()=>{
 setup();const request={type:'media.playlist',source:{scope:'library',query:'',sortBy:'fileTime',sort:'desc'}};
 const first=await service.handle(request);expect(await service.handle(request)).toBe(first);
 const window={type:'media.playbackItems',mediaIds:['m3','missing','m1','m3']};const records=await service.handle(window) as any[];expect(records.map(row=>row.id)).toEqual(['m3','m1','m3']);expect(await service.handle(window)).toBe(records);
 db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('film-progress','thumbnail','running',5)").run();expect(await service.handle(request)).toBe(first);
 db.prepare('INSERT INTO hidden_media(media_id) VALUES(?)').run('m3');expect(await service.handle(request)).not.toContain('m3');expect((await service.handle(window) as any[]).map(row=>row.id)).toEqual(['m1']);
 expect((await service.handle({...window,includeHidden:true}) as any[]).map(row=>row.id)).toEqual(['m3','m1','m3']);
});
