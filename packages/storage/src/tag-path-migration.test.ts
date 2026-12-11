import {it,expect} from 'vitest';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,createTag,createAlbum,setTagParents,addTagToMedia,removeTagFromMedia,mediaTagAssignments,searchMedia,migrateLegacyTagPaths,inheritTagAncestors,type LuminaDatabase} from './index.js';
function seed(db:LuminaDatabase,id='one'){db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1,1,?)").run(id,`C:/${id}.jpg`,`${id}.jpg`,id);}
const paths=(db:LuminaDatabase,id='one')=>(db.prepare('SELECT path_json AS path FROM media_tag_paths WHERE media_id=? ORDER BY path_json').all(id) as {path:string}[]).map(row=>JSON.parse(row.path));
for(const version of [21,22])it(`automatically backs up schema${version}, expands ambiguous associations and retains explicit parents once`,async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'lumina-tag-path-migration-')),file=path.join(directory,'library.db');let db:LuminaDatabase|undefined;
 try{
  db=openDatabase(file);seed(db);const A=createTag(db,'A'),B=createTag(db,'B'),a=createTag(db,'child');setTagParents(db,a,[A,B]);addTagToMedia(db,'one','child');addTagToMedia(db,'one','A');const album=createAlbum(db,'bound');db.prepare('INSERT INTO album_tags VALUES(?,?)').run(album.id,a);
  if(version===21)db.exec('DROP VIEW album_private_media;DROP TABLE media_tag_paths;DROP TABLE album_tag_paths');
  else db.exec("DROP INDEX idx_media_tag_paths_source;ALTER TABLE media_tag_paths DROP COLUMN source");
  db.exec(`DELETE FROM schema_migrations;INSERT INTO schema_migrations(version) VALUES(${version})`);db.close();
  db=openDatabase(file);expect((await readdir(directory)).filter(name=>name.includes('.pre-m2-'))).toHaveLength(1);
  expect(paths(db)).toEqual(expect.arrayContaining([[A],[A,a],[B,a]]));expect(paths(db)).toHaveLength(3);expect(mediaTagAssignments(db,['one']).some(row=>row.legacy)).toBe(false);
  expect(db.prepare('SELECT path_json FROM album_tag_paths WHERE album_id=?').all(album.id)).toHaveLength(2);expect(db.prepare('SELECT * FROM album_tags').all()).toEqual([]);
  removeTagFromMedia(db,'one','child',[B,a]);expect(searchMedia(db,'',{tagNames:['B']})).toHaveLength(0);removeTagFromMedia(db,'one','child',[A,a]);expect(searchMedia(db,'',{tagNames:['A']})).toHaveLength(1);
  db.close();db=openDatabase(file);expect(paths(db)).toEqual([[A]]);expect((await readdir(directory)).filter(name=>name.includes('.pre-m2-'))).toHaveLength(1);expect(db.pragma('foreign_key_check')).toEqual([]);
 }finally{if(db?.open)db.close();await rm(directory,{recursive:true,force:true,maxRetries:5});}
});
it('does not broaden selected paths; expands root references and all nested occurrences of only legacy media',()=>{
 const db=openDatabase(':memory:');try{
  for(const id of ['one','two','three'])seed(db,id);const A=createTag(db,'A'),B=createTag(db,'B'),a=createTag(db,'shared-child'),leaf=createTag(db,'leaf');setTagParents(db,a,[A,B]);setTagParents(db,leaf,[a]);db.prepare('UPDATE tags SET root_reference=1 WHERE id=?').run(a);
  addTagToMedia(db,'one','leaf',[A,a,leaf]);addTagToMedia(db,'two','leaf');addTagToMedia(db,'three','shared-child');
  const before=db.prepare('SELECT * FROM media_tags ORDER BY media_id,tag_id').all();expect(migrateLegacyTagPaths(db,{mediaIds:['two']}).media).toBe(1);expect(paths(db,'one')).toEqual([[A,a,leaf]]);expect(paths(db,'two')).toHaveLength(3);expect(paths(db,'two')).toEqual(expect.arrayContaining([[A,a,leaf],[B,a,leaf],[a,leaf]]));expect(paths(db,'three')).toEqual([]);expect(db.prepare('SELECT * FROM media_tags ORDER BY media_id,tag_id').all()).toEqual(before);
  expect(migrateLegacyTagPaths(db,{mediaIds:['two']})).toEqual({media:0,albums:0,paths:0});
 }finally{db.close();}
});
it('preserves source ownership and atomically refuses a corrupt legacy graph',()=>{
 const db=openDatabase(':memory:');try{
  seed(db);const A=createTag(db,'A'),a=createTag(db,'shared-child');setTagParents(db,a,[A]);addTagToMedia(db,'one','shared-child');db.prepare("UPDATE media_tag_origins SET source='directory' WHERE media_id='one' AND tag_id=?").run(a);
  db.prepare('INSERT INTO tag_edges VALUES(?,?)').run(a,A);expect(()=>migrateLegacyTagPaths(db)).toThrow();expect(paths(db)).toEqual([]);expect(db.prepare("SELECT source FROM media_tag_origins WHERE media_id='one' AND tag_id=?").get(a)).toEqual({source:'directory'});
  db.prepare('DELETE FROM tag_edges WHERE parent_id=? AND child_id=?').run(a,A);migrateLegacyTagPaths(db);expect(db.prepare('SELECT source FROM media_tag_paths').all()).toEqual([{source:'directory'}]);expect(()=>removeTagFromMedia(db,'one','shared-child',[A,a])).toThrow('目录规则');inheritTagAncestors(db,'one');expect(paths(db)).toEqual([[A,a]]);
 }finally{db.close();}
});

it('converts 10000 legacy records in bulk without changing indexed files, visibility or scheduling work',()=>{
 const db=openDatabase(':memory:');try{
  const A=createTag(db,'bulk-parent'),B=createTag(db,'bulk-other'),a=createTag(db,'bulk-child');setTagParents(db,a,[A,B]);
  db.exec("WITH RECURSIVE n(i) AS(VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<10000) INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) SELECT 'bulk-'||i,'C:/bulk-'||i||'.jpg','bulk-'||i||'.jpg','photo',1,1,'fingerprint-'||i FROM n");
  db.prepare('INSERT INTO media_tags SELECT id,? FROM media').run(a);inheritTagAncestors(db);const before=db.prepare('SELECT id,absolute_path,fingerprint FROM media ORDER BY id').all(),members=db.prepare('SELECT * FROM media_tags ORDER BY media_id,tag_id').all();db.exec('DELETE FROM windows_visibility_queue');const began=performance.now();
  const first=migrateLegacyTagPaths(db);const milliseconds=Math.round(performance.now()-began);expect(first).toEqual({media:10000,albums:0,paths:20000});expect(db.prepare('SELECT id,absolute_path,fingerprint FROM media ORDER BY id').all()).toEqual(before);expect(db.prepare('SELECT * FROM media_tags ORDER BY media_id,tag_id').all()).toEqual(members);expect(db.prepare('SELECT * FROM windows_visibility_queue').all()).toEqual([]);expect(db.prepare('SELECT * FROM tasks').all()).toEqual([]);expect(migrateLegacyTagPaths(db)).toEqual({media:0,albums:0,paths:0});console.log(JSON.stringify({legacyTagRecords:10000,fullPaths:first.paths,migrationMs:milliseconds}));
 }finally{db.close();}
});
