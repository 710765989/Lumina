import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mkdtemp,writeFile,readFile,stat,rm,link,utimes} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,closeDatabase,addLibraryRoot,refreshMediaStats,getMediaStats,type LuminaDatabase} from '@lumina/storage';
import {RecycleBin} from './recycle-bin.js';
import {verifyFile,moveExclusive,moveUnchanged} from './file-operations.js';
vi.mock('node:fs',async original=>{const fs=await original<typeof import('node:fs')>();return {...fs,createReadStream:vi.fn(fs.createReadStream)};});
vi.mock('node:fs/promises',async original=>{const fs=await original<typeof import('node:fs/promises')>();return {...fs,link:vi.fn(fs.link)};});
let root:string,db:LuminaDatabase,bin:RecycleBin,source:string,bytes:Buffer;
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-recycle-speed-'));source=path.join(root,'image.jpg');bytes=Buffer.alloc(2*1024*1024,61);await writeFile(source,bytes);const info=await stat(source);db=openDatabase(':memory:');addLibraryRoot(db,root,'隔离目录');db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('image',?,'image.jpg','photo',?,?,'fp')").run(source,info.size,info.mtimeMs);bin=new RecycleBin(db);vi.mocked(createReadStream).mockClear();});
afterEach(async()=>{closeDatabase(db);await rm(root,{recursive:true,force:true,maxRetries:4});});
it('moves and restores a fresh file on the same volume without reading its bytes',async()=>{
 await bin.put('image');const row=db.prepare('SELECT * FROM trash_entries WHERE media_id=?').get('image') as any;
 expect(row.state).toBe('stored');expect(JSON.parse(row.snapshot_json).sha256).toBeNull();expect(JSON.parse(row.snapshot_json).storedStamp.ino).toBe((await stat(row.stored_path)).ino);
 expect(createReadStream).not.toHaveBeenCalled();await expect(stat(source)).rejects.toMatchObject({code:'ENOENT'});expect((await readFile(row.stored_path)).equals(bytes)).toBe(true);
 await bin.restore('image');expect(createReadStream).not.toHaveBeenCalled();expect((await readFile(source)).equals(bytes)).toBe(true);expect(db.prepare('SELECT 1 FROM trash_entries').get()).toBeUndefined();
});
it('updates cached counts incrementally through move, restore and purge without scanning unrelated media',async()=>{
 for(let i=0;i<100;i++)db.prepare("INSERT INTO media(id,absolute_path,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,'photo',1,1,?)").run('unrelated-'+i,path.join(root,i+'.jpg'),'unrelated-'+i);
 const initial=refreshMediaStats(db),prepare=vi.spyOn(db,'prepare');
 await bin.put('image');expect(getMediaStats(db).total).toBe(100);expect(getMediaStats(db).totalSizeBytes).toBe(100);
 await bin.restore('image');expect(getMediaStats(db)).toEqual(initial);
 await bin.put('image');await bin.purge('image','permanent');expect(getMediaStats(db).total).toBe(100);
 expect(prepare.mock.calls.filter(([sql])=>sql.includes('AS total_size_bytes'))).toHaveLength(0);prepare.mockRestore();
});
it('rolls cached counts back if moving a source fails',async()=>{
 const initial=refreshMediaStats(db);vi.mocked(link).mockRejectedValueOnce(Object.assign(Error('injected failure'),{code:'EIO'}));
 await expect(bin.put('image')).rejects.toThrow('injected failure');expect(getMediaStats(db)).toEqual(initial);expect(db.prepare('SELECT 1 FROM trash_entries').get()).toBeUndefined();expect((await readFile(source)).equals(bytes)).toBe(true);
});
it('does not subtract or add hidden-by-tag media from the available counts twice',async()=>{
 db.prepare("INSERT INTO tags(id,name) VALUES('hidden','隐藏标签')").run();db.prepare("INSERT INTO tag_options(tag_id,blocked) VALUES('hidden',1)").run();db.prepare("INSERT INTO media_tags(media_id,tag_id) VALUES('image','hidden')").run();
 const initial=refreshMediaStats(db);expect(initial.total).toBe(0);await bin.put('image');expect(getMediaStats(db)).toEqual(initial);await bin.restore('image');expect(getMediaStats(db)).toEqual(initial);
});
it('retains full content verification for duplicate cleanup even on the same volume',async()=>{
 await bin.put('image',undefined,true);const row=db.prepare('SELECT snapshot_json FROM trash_entries').get() as any;
 expect(JSON.parse(row.snapshot_json).sha256).toBe(createHash('sha256').update(bytes).digest('hex'));expect(createReadStream).toHaveBeenCalledTimes(1);
});
it('verifies copy fallback and saves the checksum before the source is removed',async()=>{
 vi.mocked(link).mockRejectedValueOnce(Object.assign(Error('cross-device'),{code:'EXDEV'})).mockRejectedValueOnce(Object.assign(Error('cross-device'),{code:'EXDEV'}));
 await bin.put('image');const entry=db.prepare('SELECT * FROM trash_entries').get() as any;
 expect(JSON.parse(entry.snapshot_json).sha256).toBe(createHash('sha256').update(bytes).digest('hex'));expect(createReadStream).toHaveBeenCalled();expect((await readFile(entry.stored_path)).equals(bytes)).toBe(true);await expect(stat(source)).rejects.toMatchObject({code:'ENOENT'});
 await bin.restore('image');expect((await readFile(source)).equals(bytes)).toBe(true);
});
it('can retry a restore cancelled after linking without treating its own rollback as a file change',async()=>{
 await bin.put('image');const entry=db.prepare('SELECT * FROM trash_entries').get() as any,abort=new AbortController(),real=await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
 vi.mocked(link).mockImplementationOnce(async(from,to)=>{await real.link(from,to);abort.abort();});
 await expect(bin.restore('image',undefined,abort.signal)).rejects.toThrow('取消');expect((await readFile(entry.stored_path)).equals(bytes)).toBe(true);await expect(stat(source)).rejects.toMatchObject({code:'ENOENT'});
 await bin.restore('image');expect((await readFile(source)).equals(bytes)).toBe(true);expect(createReadStream).not.toHaveBeenCalled();
});
it('recovers a same-volume move checkpoint after unlinking the source and never repeats the file move',async()=>{
 await bin.put('image');const row=db.prepare('SELECT * FROM trash_entries').get() as any,snapshot=JSON.parse(row.snapshot_json);delete snapshot.storedStamp;
 db.prepare("UPDATE trash_entries SET state='moving',snapshot_json=?").run(JSON.stringify(snapshot));await new RecycleBin(db).recover();
 expect((db.prepare('SELECT state FROM trash_entries').get() as any).state).toBe('stored');await bin.put('image');expect(createReadStream).not.toHaveBeenCalled();await bin.restore('image');expect((await readFile(source)).equals(bytes)).toBe(true);
});
it('refuses changed stored bytes when no content checksum exists, including an unchanged size and mtime',async()=>{
 await bin.put('image');const entry=db.prepare('SELECT stored_path AS file FROM trash_entries').get() as any,before=await stat(entry.file),modified=Buffer.from(bytes);modified[0]=99;await writeFile(entry.file,modified);await utimes(entry.file,before.atime,before.mtime);
 await expect(bin.restore('image')).rejects.toThrow('变化');await expect(bin.purge('image','permanent')).rejects.toThrow('变化');expect((await readFile(entry.file)).equals(modified)).toBe(true);await expect(stat(source)).rejects.toMatchObject({code:'ENOENT'});
});
it('refuses to reuse a verification after the file changes and never overwrites another destination',async()=>{
 const receipt=await verifyFile(source),target=path.join(root,'changed.jpg');await writeFile(source,'changed');
 await expect(moveExclusive(source,target,receipt.hash,undefined,receipt)).rejects.toThrow('变化');expect(await readFile(source,'utf8')).toBe('changed');await expect(stat(target)).rejects.toMatchObject({code:'ENOENT'});
 const updated=await verifyFile(source);await writeFile(target,'destination');await expect(moveExclusive(source,target,updated.hash,undefined,updated)).rejects.toMatchObject({code:'EEXIST'});expect(await readFile(target,'utf8')).toBe('destination');expect(await readFile(source,'utf8')).toBe('changed');
});
it('does not overwrite a destination or accept a stale source stamp on a hash-free move',async()=>{
 const expected=await stat(source),target=path.join(root,'occupied.jpg');await writeFile(target,'keep destination');
 await expect(moveUnchanged(source,target,expected,()=>{})).rejects.toMatchObject({code:'EEXIST'});expect(await readFile(target,'utf8')).toBe('keep destination');expect((await readFile(source)).equals(bytes)).toBe(true);
 await writeFile(source,'changed');await expect(moveUnchanged(source,path.join(root,'unused.jpg'),expected,()=>{})).rejects.toThrow('变化');expect(await readFile(source,'utf8')).toBe('changed');
});
it('preserves a concurrent write during a hash-free move and removes only its own staged link',async()=>{
 const expected=await stat(source),target=path.join(root,'concurrent.jpg'),real=await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
 vi.mocked(link).mockImplementationOnce(async(from,to)=>{await real.link(from,to);await writeFile(source,'new content');});
 await expect(moveUnchanged(source,target,expected,()=>{})).rejects.toThrow('变化');expect(await readFile(source,'utf8')).toBe('new content');await expect(stat(target)).rejects.toMatchObject({code:'ENOENT'});
});
it('finishes an interrupted hard-link checkpoint without hashing or deleting a different source',async()=>{
 await bin.put('image');const row=db.prepare('SELECT * FROM trash_entries').get() as any,snapshot=JSON.parse(row.snapshot_json),real=await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
 await real.link(row.stored_path,source);const info=await stat(source);snapshot.moveStamp={dev:info.dev,ino:info.ino,size:info.size,mtimeMs:info.mtimeMs,ctimeMs:info.ctimeMs};delete snapshot.storedStamp;
 db.prepare("UPDATE trash_entries SET state='moving',snapshot_json=?").run(JSON.stringify(snapshot));await bin.put('image');expect(createReadStream).not.toHaveBeenCalled();await expect(stat(source)).rejects.toMatchObject({code:'ENOENT'});expect((await readFile(row.stored_path)).equals(bytes)).toBe(true);await bin.restore('image');expect((await readFile(source)).equals(bytes)).toBe(true);
});
it('keeps the original and removes the staged link when a verified move is cancelled',async()=>{
 const receipt=await verifyFile(source),target=path.join(root,'cancelled.jpg'),abort=new AbortController();abort.abort();
 await expect(moveExclusive(source,target,receipt.hash,abort.signal,receipt)).rejects.toThrow('取消');expect((await readFile(source)).equals(bytes)).toBe(true);await expect(stat(target)).rejects.toMatchObject({code:'ENOENT'});
});

it('verifies the copied destination when hard links are unavailable instead of trusting the in-memory receipt',async()=>{
 const receipt=await verifyFile(source),target=path.join(root,'copy-fallback.jpg');vi.mocked(link).mockRejectedValueOnce(Object.assign(Error('cross-device'),{code:'EXDEV'}));
 const result=await moveExclusive(source,target,receipt.hash,undefined,receipt);expect(result.copied).toBe(true);expect((await readFile(target)).equals(bytes)).toBe(true);await expect(stat(source)).rejects.toMatchObject({code:'ENOENT'});
 expect(vi.mocked(createReadStream).mock.calls.some(call=>call[0]===target)).toBe(true);
});
it('keeps changed source bytes when a concurrent write happens after the hard link is created',async()=>{
 const receipt=await verifyFile(source),target=path.join(root,'changed-during-link.jpg'),real=await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
 vi.mocked(link).mockImplementationOnce(async(from,to)=>{await real.link(from,to);await writeFile(source,'modified during link');});
 await expect(moveExclusive(source,target,receipt.hash,undefined,receipt)).rejects.toThrow('变化');expect(await readFile(source,'utf8')).toBe('modified during link');await expect(stat(target)).rejects.toMatchObject({code:'ENOENT'});
});

it('purges an unchanged stored file without reading its bytes and cleans its index',async()=>{
 db.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)').run('image',source);await bin.put('image');const entry=db.prepare('SELECT stored_path AS file FROM trash_entries').get() as {file:string};vi.mocked(createReadStream).mockClear();
 await bin.purge('image','permanent');expect(createReadStream).not.toHaveBeenCalled();await expect(stat(entry.file)).rejects.toMatchObject({code:'ENOENT'});expect(db.prepare('SELECT 1 FROM media').get()).toBeUndefined();expect(db.prepare('SELECT 1 FROM media_fts').get()).toBeUndefined();
});
it('uses the scanner identity for unchanged older same-volume entries, but hashes legacy records without one',async()=>{
 await bin.put('image');const entry=db.prepare('SELECT stored_path AS file,snapshot_json AS snapshot FROM trash_entries').get() as any,info=await stat(entry.file),snapshot=JSON.parse(entry.snapshot);delete snapshot.storedStamp;db.prepare('UPDATE trash_entries SET snapshot_json=?').run(JSON.stringify(snapshot));db.prepare('INSERT INTO media_details(media_id,file_identity) VALUES(?,?)').run('image',`${info.dev}:${info.ino}`);vi.mocked(createReadStream).mockClear();
 await bin.purge('image','permanent');expect(createReadStream).not.toHaveBeenCalled();
});
it('fully checks an older record with unknown identity before deleting it',async()=>{
 await bin.put('image',undefined,true);const entry=db.prepare('SELECT snapshot_json AS snapshot FROM trash_entries').get() as any,snapshot=JSON.parse(entry.snapshot);delete snapshot.storedStamp;db.prepare('UPDATE trash_entries SET snapshot_json=?').run(JSON.stringify(snapshot));vi.mocked(createReadStream).mockClear();
 await bin.purge('image','permanent');expect(createReadStream).toHaveBeenCalledTimes(1);
});
it('retains modified stored bytes even if their size and modification time have been restored',async()=>{
 await bin.put('image');const entry=db.prepare('SELECT stored_path AS file FROM trash_entries').get() as {file:string},before=await stat(entry.file),modified=Buffer.from(bytes);modified[0]=255;await writeFile(entry.file,modified);await utimes(entry.file,before.atime,before.mtime);
 await expect(bin.purge('image','permanent')).rejects.toThrow('内容已变化');expect((await readFile(entry.file)).equals(modified)).toBe(true);expect(db.prepare("SELECT 1 FROM media WHERE id='image'").get()).toBeTruthy();expect(db.prepare('SELECT 1 FROM trash_entries').get()).toBeTruthy();
});
it('cleans FTS once for a batch, preserves unrelated rows and recovers a deferred cleanup marker',async()=>{
 const ids:string[]=[];for(let n=0;n<6;n++){const id='batch-'+n,file=path.join(root,id+'.jpg');await writeFile(file,'small');const info=await stat(file);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,file,path.basename(file),info.size,info.mtimeMs,id);db.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)').run(id,file);await bin.put(id);ids.push(id);}
 db.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)').run('image',source);const prepare=vi.spyOn(db,'prepare');
 const results=await bin.batch(ids.slice(0,5),id=>bin.purge(id,'permanent'));expect(results.every(row=>row.ok)).toBe(true);expect(prepare.mock.calls.filter(([sql])=>sql.startsWith('DELETE FROM media_fts'))).toHaveLength(1);prepare.mockRestore();
 expect(db.prepare('SELECT media_id FROM media_fts ORDER BY media_id').all()).toEqual([{media_id:ids[5]},{media_id:'image'}]);expect(db.pragma('foreign_key_check')).toEqual([]);
 await bin.batch([ids[5]!],id=>bin.purge(id,'permanent'),false,true);expect(db.prepare("SELECT 1 FROM settings WHERE key='fts-orphan-cleanup'").get()).toBeTruthy();expect(db.prepare('SELECT 1 FROM media_fts WHERE media_id=?').get(ids[5])).toBeTruthy();
 await new RecycleBin(db).recover();expect(db.prepare('SELECT media_id FROM media_fts').all()).toEqual([{media_id:'image'}]);expect(db.prepare("SELECT 1 FROM settings WHERE key='fts-orphan-cleanup'").get()).toBeUndefined();
});


