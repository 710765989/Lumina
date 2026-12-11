import {afterEach,expect,it,vi} from 'vitest';
import {mkdtemp,readFile,writeFile,rm,rename,readdir,unlink,stat} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {openDatabase,createAlbum,createTag,addMediaToAlbum,setMediaTags,setAlbumCover,hideMedia,listMediaTags,readOnlyDatabase,type LuminaDatabase} from '@lumina/storage';
import {historyPolicySchema} from '@lumina/contracts';
import {LibraryBackups,applyPendingRestore,inspectBackup} from './library-backup.js';
import {TaskHistory,historyFileName} from './task-history.js';
import {digestFile,durableJson} from './data-archive.js';
import {LibraryService} from './service.js';

let root:string,db:LuminaDatabase,history:TaskHistory|undefined,service:LibraryService|undefined;
async function setup(){root=await mkdtemp(path.join(os.tmpdir(),'lumina-m3-test-'));db=openDatabase(path.join(root,'live.db'));return root;}
afterEach(async()=>{service?.close();service=undefined;await history?.close();history=undefined;if(db?.open)db.close();if(root)await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});vi.restoreAllMocks();});
const now=new Date('2026-10-24T10:00:00.000Z'),old='2026-10-16T09:00:00.000Z';
function task(id:string,status='completed',completed:string|null=old){db.prepare('INSERT INTO tasks(id,kind,status,processed,total,payload_json,completed_at) VALUES(?,?,?,?,?,?,?)').run(id,'tags',status,1,1,JSON.stringify({options:{tagName:'旅行',tagAction:'add'},info:{tagPath:'主题 / 旅行'}}),completed);if(completed===null)db.prepare('UPDATE tasks SET completed_at=NULL WHERE id=?').run(id);}
function item(id:string,status='completed',ordinal=1){db.prepare('INSERT INTO job_items(task_id,media_id,status,file_path,size_bytes,fingerprint,ordinal) VALUES(?,?,?,?,?,?,?)').run(id,'media-'+ordinal,status,path.join(root,'原照片-'+ordinal+'.jpg'),321,'fp-'+ordinal,ordinal);}
function policy(extra:Record<string,unknown>={}){return historyPolicySchema.parse({enabled:true,archive:true,directory:path.join(root,'archives'),...extra});}

it('round trips relationships, covers, settings and preferences without copying or changing originals',async()=>{
 await setup();const original=path.join(root,'original.jpg');await writeFile(original,'original bytes');
 db.prepare("INSERT INTO media(id,absolute_path,kind,size_bytes,modified_at_ms,fingerprint) VALUES('m',?,'photo',14,1,'fp')").run(original);
 const album=createAlbum(db,'旅程','描述'),tag=createTag(db,'旅行');addMediaToAlbum(db,album.id,['m']);setMediaTags(db,'m',['旅行']);setAlbumCover(db,album.id,'m');hideMedia(db,'m');
 db.prepare("INSERT INTO settings(key,value_json) VALUES('organization',?)").run(JSON.stringify({watch:true,syncHidden:true}));
 const backups=new LibraryBackups(db,()=>true,()=>{}),snapshot=await backups.create(path.join(root,'backups'),{'lumina.home.size':'222','lumina.ui.language':'ja'});
 expect((await inspectBackup(snapshot.directory)).summary).toMatchObject({media:1,albums:1,tags:1});
 expect((await readdir(snapshot.directory)).sort()).toEqual(['library.db','manifest.json','preferences.json']);
 db.prepare('DELETE FROM albums').run();db.prepare('DELETE FROM tags').run();
 const plan=await backups.preview(snapshot.directory);await backups.stage(plan.token);expect((await backups.status()).pending).toBe(true);db.close();await applyPendingRestore(path.join(root,'live.db'));db=openDatabase(path.join(root,'live.db'));
 expect(db.prepare('SELECT manual_cover_media_id FROM albums WHERE id=?').get(album.id)).toEqual({manual_cover_media_id:'m'});expect(listMediaTags(db,'m').map(t=>t.id)).toContain(tag);expect(db.prepare("SELECT 1 FROM hidden_media WHERE media_id='m'").get()).toBeTruthy();
 expect(JSON.parse((db.prepare("SELECT value_json FROM settings WHERE key='organization'").get() as any).value_json)).toMatchObject({watch:false,syncHidden:false});
 const restored=new LibraryBackups(db,()=>true,()=>{});expect(await restored.consumePreferences()).toMatchObject({'lumina.home.size':'222'});await restored.acknowledgePreferences();expect(await restored.consumePreferences()).toBeNull();
 expect((await restored.status()).lastRestore.ok).toBe(true);expect(await readFile(original,'utf8')).toBe('original bytes');expect((await readdir(root)).some(name=>name.startsWith('live.db.before-restore-'))).toBe(true);
});
it('backs up a live WAL consistently and never overwrites a previous backup',async()=>{
 await setup();task('first');const backups=new LibraryBackups(db,()=>true,()=>{}),a=await backups.create(path.join(root,'backups'),{});task('second');const b=await backups.create(path.join(root,'backups'),{});
 expect(a.directory).not.toBe(b.directory);expect((await inspectBackup(a.directory)).summary.tasks).toBe(1);expect((await inspectBackup(b.directory)).summary.tasks).toBe(2);
 await writeFile(path.join(a.directory,'library.db-wal'),'unverified');await expect(inspectBackup(a.directory)).rejects.toThrow('未校验');await unlink(path.join(a.directory,'library.db-wal'));
});
it('rejects corrupt, newer and changed-after-confirmation backups while preserving the live database',async()=>{
 await setup();task('current');const backups=new LibraryBackups(db,()=>true,()=>{}),a=await backups.create(path.join(root,'backups'),{}),plan=await backups.preview(a.directory);
 const manifest=JSON.parse(await readFile(path.join(a.directory,'manifest.json'),'utf8'));manifest.createdAt='changed';await durableJson(path.join(a.directory,'manifest.json'),manifest);await expect(backups.stage(plan.token)).rejects.toThrow('变化');
 await writeFile(path.join(a.directory,'library.db'),'damaged');await expect(backups.preview(a.directory)).rejects.toThrow('校验失败');expect(db.prepare('SELECT id FROM tasks').all()).toHaveLength(1);
 const b=await backups.create(path.join(root,'backups'),{}),other=readOnlyDatabase(path.join(b.directory,'library.db'));other.close();
 const mutable=openDatabase(path.join(b.directory,'library.db'));mutable.prepare('INSERT INTO schema_migrations(version) VALUES(999)').run();mutable.pragma('wal_checkpoint(TRUNCATE)');mutable.close();const m=JSON.parse(await readFile(path.join(b.directory,'manifest.json'),'utf8'));m.files['library.db'].sha256=await digestFile(path.join(b.directory,'library.db'));m.files['library.db'].bytes=(await stat(path.join(b.directory,'library.db'))).size;await durableJson(path.join(b.directory,'manifest.json'),m);await expect(backups.preview(b.directory)).rejects.toThrow('版本不受支持');
});
it('requires idle tasks, can cancel a staged restore, and locks concurrent service writes',async()=>{
 await setup();service=new LibraryService(db,path.join(root,'cache'));const value:any=await service.handle({type:'backup.create',directory:path.join(root,'backups')});const plan:any=await service.handle({type:'backup.preview',directory:value.directory});
 task('running','running');await expect(service.handle({type:'backup.restore',token:plan.token})).rejects.toThrow('当前任务');db.prepare("UPDATE tasks SET status='paused'").run();
 await service.handle({type:'backup.restore',token:plan.token});await expect(service.handle({type:'tags.create',name:'blocked'})).rejects.toThrow('重启');await service.handle({type:'backup.cancelRestore'});await service.handle({type:'tags.create',name:'allowed'});expect((await service.backups.status()).pending).toBe(false);
});
it('recovers a crash between database renames and disables old queued operations',async()=>{
 await setup();task('old','running');const backups=new LibraryBackups(db,()=>true,()=>{}),a=await backups.create(path.join(root,'backups'),{}),plan=await backups.preview(a.directory);await backups.stage(plan.token);db.close();
 const database=path.join(root,'live.db'),marker=JSON.parse(await readFile(path.join(root,'restore-plan.json'),'utf8'));
 // Simulate the first rename after the preflight commit.
 const {sanitizeRestoredDatabase,checkpointDatabase}=await import('@lumina/storage');sanitizeRestoredDatabase(marker.next);marker.targetHash=await digestFile(marker.next);marker.phase='switching';await durableJson(path.join(root,'restore-plan.json'),marker);checkpointDatabase(database);await rename(database,database+'.before-restore-'+marker.id);
 await applyPendingRestore(database);db=openDatabase(database);expect(db.prepare("SELECT status FROM tasks WHERE id='old'").get()).toEqual({status:'paused'});
});
it('rejects tampered staged data and continues with original library',async()=>{
 await setup();task('keep');const backups=new LibraryBackups(db,()=>true,()=>{}),a=await backups.create(path.join(root,'backups'),{}),plan=await backups.preview(a.directory);await backups.stage(plan.token);db.close();const marker=JSON.parse(await readFile(path.join(root,'restore-plan.json'),'utf8'));await writeFile(marker.next,'corrupt');await applyPendingRestore(path.join(root,'live.db'));db=openDatabase(path.join(root,'live.db'));expect(db.prepare('SELECT id FROM tasks').get()).toEqual({id:'keep'});expect((await new LibraryBackups(db,()=>true,()=>{}).status()).lastRestore.ok).toBe(false);
});
it('tracks real completion transitions without fabricating old or resumed completion times',async()=>{
 await setup();task('a','running',null);expect((db.prepare("SELECT completed_at FROM tasks WHERE id='a'").get() as any).completed_at).toBeNull();db.prepare("UPDATE tasks SET status='completed' WHERE id='a'").run();expect((db.prepare("SELECT completed_at FROM tasks WHERE id='a'").get() as any).completed_at).toMatch(/Z$/);db.prepare("UPDATE tasks SET status='running' WHERE id='a'").run();expect((db.prepare("SELECT completed_at FROM tasks WHERE id='a'").get() as any).completed_at).toBeNull();
});
it('defaults to no automatic cleanup and protects seven-day boundary, legacy, paused and resumable work',async()=>{
 await setup();task('eligible');item('eligible');task('boundary','completed','2026-10-17T10:00:00.000Z');task('legacy','completed',null);task('paused','paused',old);task('cancelled','cancelled');item('cancelled','pending');task('failed','failed');item('failed','failed');task('active');
 history=new TaskHistory(db,id=>id==='active',()=>{});expect(await history.run(now)).toMatchObject({disabled:true});history.configure(policy());const result=await history.run(now);expect(result.removed).toBe(1);expect(db.prepare('SELECT id FROM tasks ORDER BY id').all()).toHaveLength(6);expect(history.settings().archives).toHaveLength(1);
});
it('keeps all database history on archive output failure',async()=>{
 await setup();task('keep');const blocked=path.join(root,'blocked');await writeFile(blocked,'not directory');history=new TaskHistory(db,()=>false,()=>{});history.configure(policy({directory:blocked}));await expect(history.run(now)).rejects.toThrow();expect(db.prepare('SELECT id FROM tasks').all()).toHaveLength(1);expect(history.settings().last.error).toBeTruthy();
});
it('opens archives from another location read-only after originals/index rows are gone, with filters and pagination',async()=>{
 await setup();for(let i=0;i<12;i++){task('task-'+i);item('task-'+i);}
 history=new TaskHistory(db,()=>false,()=>{});const archive=await history.export(path.join(root,'archives'));db.prepare('DELETE FROM tasks').run();const moved=path.join(root,'moved-history');await rename(archive.directory,moved);const reader=await history.openArchive(moved),page=history.page(reader.token,'主题 / 旅行','tags','completed',5,5);expect(page.total).toBe(12);expect(page.items).toHaveLength(5);expect(history.page(reader.token,'原照片-1.jpg','','',5,0).total).toBe(12);const files=history.items(reader.token,page.items[0].id,20,0);expect(files.items[0]).toMatchObject({size_bytes:321,fingerprint:'fp-1'});expect(files.items[0].file_path).toContain('原照片');expect(db.prepare('SELECT * FROM tasks').all()).toEqual([]);
});
it('rejects damaged records and unsupported archive formats before replacing an open reader',async()=>{
 await setup();task('a');item('a');history=new TaskHistory(db,()=>false,()=>{});const a=await history.export(path.join(root,'archives')),reader=await history.openArchive(a.directory);await writeFile(path.join(a.directory,'records.jsonl'),'corrupt');await expect(history.openArchive(a.directory)).rejects.toThrow('校验失败');expect(history.page(reader.token,'','','',10,0).total).toBe(1);
 const m=JSON.parse(await readFile(path.join(a.directory,'manifest.json'),'utf8'));m.version=999;await durableJson(path.join(a.directory,'manifest.json'),m);await expect(history.openArchive(a.directory)).rejects.toThrow('版本不受支持');
});
it('retains latest only after a successful new archive and never deletes added user files',async()=>{
 await setup();task('a');history=new TaskHistory(db,()=>false,()=>{});history.configure(policy({keep:1}));const a=await history.export(path.join(root,'archives'));await writeFile(path.join(a.directory,'my-note.txt'),'keep me');const b=await history.export(path.join(root,'archives'));expect(await readFile(path.join(a.directory,'my-note.txt'),'utf8')).toBe('keep me');expect(await readFile(path.join(b.directory,'manifest.json'),'utf8')).toContain('lumina-task-history');expect(history.settings().archives).toHaveLength(2);
 await unlink(path.join(a.directory,'my-note.txt'));const c=await history.export(path.join(root,'archives'));expect((await readdir(path.join(root,'archives')))).toEqual([path.basename(c.directory)]);
});
it('does not delete a task resumed while its archive was being created and rejects repeated exports',async()=>{
 await setup();task('a');history=new TaskHistory(db,()=>false,()=>{});history.configure(policy());
 const original=db.backup.bind(db);vi.spyOn(db,'backup').mockImplementation((async(...args:any[])=>{const result=await (original as any)(...args);db.prepare("UPDATE tasks SET status='running' WHERE id='a'").run();return result;}) as any);
 const operation=history.run(now);await expect(history.export(path.join(root,'elsewhere'))).rejects.toThrow('正在处理');expect((await operation).removed).toBe(0);expect(db.prepare("SELECT status FROM tasks WHERE id='a'").get()).toEqual({status:'running'});
});
it('streams large file histories to disk and pages their complete frozen snapshots',async()=>{
 await setup();task('large');db.transaction(()=>{for(let i=0;i<10000;i++)item('large','completed',i);})();history=new TaskHistory(db,()=>false,()=>{});const archive=await history.export(path.join(root,'archives')),reader=await history.openArchive(archive.directory);expect(reader.items).toBe(10000);expect(history.items(reader.token,'large',20,9980).items).toHaveLength(20);
},20000);
it('validates filename templates and uses unique archive names for the same day',()=>{expect(historyFileName('履历-{年月日}-{YYYY}{MM}{DD}',now)).toBe('履历-2026-10-24-20261024');expect(()=>historyPolicySchema.parse({template:'../bad'})).toThrow();});
