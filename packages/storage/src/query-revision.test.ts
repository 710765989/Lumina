import {it,expect,vi} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,libraryFormats,queryRevision} from './index.js';
it('reuses suffix results across task writes and duplicate hashes, but invalidates content and visibility changes',()=>{
 const db=openDatabase(':memory:');try{
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('photo','C:/fixture.jpg','fixture.jpg','photo',10,0,'one')").run();
 const prepare=vi.spyOn(db,'prepare'),scans=()=>prepare.mock.calls.filter(([sql])=>String(sql).startsWith('SELECT COALESCE(NULLIF(m.file_name')).length;
 expect(libraryFormats(db)).toEqual(['jpg']);expect(scans()).toBe(1);const revision=queryRevision(db);
 db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('job','thumbnail','running',10)").run();for(let i=0;i<10;i++){db.prepare("UPDATE tasks SET processed=? WHERE id='job'").run(i);expect(libraryFormats(db)).toEqual(['jpg']);}expect(scans()).toBe(1);
 db.prepare("INSERT INTO media_details(media_id,content_hash,hash_fingerprint) VALUES('photo','hash','one')").run();db.prepare("UPDATE media_details SET content_hash='new-hash' WHERE media_id='photo'").run();expect(queryRevision(db)).toBe(revision);expect(libraryFormats(db)).toEqual(['jpg']);expect(scans()).toBe(1);
 db.prepare("UPDATE media SET file_name='fixture.png' WHERE id='photo'").run();expect(libraryFormats(db)).toEqual(['png']);expect(scans()).toBe(2);
 db.prepare("UPDATE media_details SET missing=1 WHERE media_id='photo'").run();expect(libraryFormats(db)).toEqual([]);expect(scans()).toBe(3);
 db.prepare("UPDATE media_details SET missing=0,metadata_json='{\"rating\":5}' WHERE media_id='photo'").run();expect(queryRevision(db)).toBeGreaterThan(revision);expect(libraryFormats(db)).toEqual(['png']);expect(scans()).toBe(4);prepare.mockRestore();
 }finally{db.close();}
});
it('invalidates suffix caches for commits from another connection and updates legacy revision triggers on reopen',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-query-revision-')),file=path.join(root,'library.db');let db=openDatabase(file);
 try{expect(libraryFormats(db)).toEqual([]);const other=openDatabase(file);try{other.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('other','C:/a.webm','a.webm','video',10,0,'one')").run();}finally{other.close();}expect(libraryFormats(db)).toEqual(['webm']);
 db.exec('DROP TRIGGER library_revision_media_details_update;CREATE TRIGGER library_revision_media_details_update AFTER UPDATE ON media_details BEGIN UPDATE library_query_revision SET revision=revision+1 WHERE id=1;END;');db.close();db=openDatabase(file);db.prepare("INSERT INTO media_details(media_id) VALUES('other')").run();const revision=queryRevision(db);db.prepare("UPDATE media_details SET content_hash='cached' WHERE media_id='other'").run();expect(queryRevision(db)).toBe(revision);db.prepare("UPDATE media_details SET metadata_json='{\"width\":1}' WHERE media_id='other'").run();expect(queryRevision(db)).toBeGreaterThan(revision);
 }finally{if(db.open)db.close();await rm(root,{recursive:true,force:true});}
});
