import {afterEach,it,expect} from 'vitest';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,createAlbum,addLibraryRoot,saveDirectoryConfiguration,ensureDirectoryAlbums,type LuminaDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';
import {existingDirectoryAlbums} from './directory-album-visibility.js';
let temp:string,db:LuminaDatabase,service:LibraryService;
afterEach(async()=>{service?.close();if(db?.open)db.close();if(temp)await rm(temp,{recursive:true,force:true});});
async function setup(){temp=await mkdtemp(path.join(os.tmpdir(),'lumina-subalbums-'));db=openDatabase(':memory:');const root=addLibraryRoot(db,temp,'主相册');await mkdir(path.join(temp,'real'));saveDirectoryConfiguration(db,root.id,{autoAlbums:true,hierarchy:true,rules:[]});ensureDirectoryAlbums(db,root.id,['real','removed','removed/deep']);service=new LibraryService(db,undefined,{maintenanceOnly:true});return root;}
it('omits nonexistent empty automatic children but preserves real empty folders and user-created albums',async()=>{
 await setup();const manual=createAlbum(db,'手动空相册');const before=db.prepare('SELECT * FROM albums ORDER BY id').all();const rows=await service.handle({type:'albums.list'}) as any[];
 expect(rows.map(row=>row.name).sort()).toEqual(['主相册','real',manual.name].sort());expect(db.prepare('SELECT * FROM albums ORDER BY id').all()).toEqual(before);
 // Scoped readers must never gain an album outside the supplied list.
 expect(await existingDirectoryAlbums(db,[rows.find(row=>row.id===manual.id)])).toEqual([rows.find(row=>row.id===manual.id)]);
});
it('keeps offline/disabled roots and a missing parent that organizes a retained manual child',async()=>{
 const root=await setup();const removed=db.prepare("SELECT id FROM albums WHERE name='removed'").get() as {id:string};const manual=createAlbum(db,'独立整理');db.prepare('UPDATE albums SET parent_id=? WHERE id=?').run(removed.id,manual.id);
 let rows=await service.handle({type:'albums.list'}) as any[];expect(rows.some(row=>row.id===removed.id)).toBe(true);expect(rows.find(row=>row.id===manual.id).parentId).toBe(removed.id);
 db.prepare('UPDATE library_roots SET enabled=0 WHERE id=?').run(root.id);rows=await service.handle({type:'albums.list'}) as any[];expect(rows.some(row=>row.name==='deep')).toBe(true);
 db.prepare('UPDATE library_roots SET enabled=1,absolute_path=? WHERE id=?').run(path.join(temp,'offline'),root.id);rows=await service.handle({type:'albums.list'}) as any[];expect(rows.some(row=>row.name==='deep')).toBe(true);
});
it('rechecks directory-only changes without adding scan tasks, and restores the same album when a folder reappears',async()=>{
 const root=await setup();const initial=await service.handle({type:'albums.list'}) as any[],real=initial.find(row=>row.name==='real');await rm(path.join(temp,'real'),{recursive:true});
 const {scanDirectory}=await import('./index.js');await scanDirectory(db,temp,{rootId:root.id,changedPaths:[path.join(temp,'real')]});let rows=await service.handle({type:'albums.list'}) as any[];expect(rows.some(row=>row.id===real.id)).toBe(false);expect(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE kind='scan'").get()).toEqual({n:0});
 await mkdir(path.join(temp,'real'));await scanDirectory(db,temp,{rootId:root.id,changedPaths:[path.join(temp,'real')]});rows=await service.handle({type:'albums.list'}) as any[];expect(rows.find(row=>row.name==='real').id).toBe(real.id);
});
