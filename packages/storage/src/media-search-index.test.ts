import {afterEach,it,expect,vi} from 'vitest';
import {openDatabase,closeDatabase,syncMediaSearchIndex,deleteMediaSearchIndex,type LuminaDatabase} from './index.js';
let db:LuminaDatabase;
afterEach(()=>closeDatabase(db));
function setup(){db=openDatabase(':memory:');for(const id of ['a','b'])db.prepare("INSERT INTO media(id,absolute_path,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,'photo',1,1,?)").run(id,'C:/'+id+'.jpg',id);}
const record=(id:string,name=id)=>({id,absolutePath:'C:/'+name+'.jpg',kind:'photo' as const,sizeBytes:1,modifiedAtMs:1,fingerprint:id});
it('backfills legacy duplicate search rows once and replaces them using indexed rowids',()=>{
 setup();db.prepare("INSERT INTO media_fts(media_id,searchable) VALUES('a','old'),('a','duplicate'),('b','keep')").run();
 syncMediaSearchIndex(db,record('a','first'));const prepare=vi.spyOn(db,'prepare');
 for(let i=0;i<20;i++)syncMediaSearchIndex(db,record('a','updated-'+i));
 expect(prepare.mock.calls.some(([sql])=>sql==='DELETE FROM media_fts WHERE media_id=?')).toBe(false);prepare.mockRestore();
 expect(db.prepare('SELECT media_id,searchable FROM media_fts ORDER BY media_id').all()).toEqual([{media_id:'a',searchable:'C:/updated-19.jpg photo'},{media_id:'b',searchable:'keep'}]);
 expect(db.prepare('SELECT COUNT(*) AS n FROM media_search_rows').get()).toEqual({n:2});expect(db.pragma('foreign_key_check')).toEqual([]);
});
it('retains compatibility with direct legacy writers and removes locator rows with the media',()=>{
 setup();syncMediaSearchIndex(db,record('a'),true);db.prepare("INSERT INTO media_fts(media_id,searchable) VALUES('b','legacy')").run();
 syncMediaSearchIndex(db,record('b'));expect(db.prepare("SELECT COUNT(*) AS n FROM media_fts WHERE media_id='b'").get()).toEqual({n:1});
 db.transaction(()=>{deleteMediaSearchIndex(db,'b');db.prepare("DELETE FROM media WHERE id='b'").run();})();
 expect(db.prepare("SELECT 1 FROM media_search_rows WHERE media_id='b'").get()).toBeUndefined();expect(db.prepare('SELECT media_id FROM media_fts').all()).toEqual([{media_id:'a'}]);
});
it('survives rollback of the first lazy initialization and rolls back documents with their locator',()=>{
 setup();db.prepare("INSERT INTO media_fts(media_id,searchable) VALUES('a','old')").run();
 expect(()=>db.transaction(()=>{syncMediaSearchIndex(db,record('a'));throw Error('rollback');})()).toThrow('rollback');
 expect(db.prepare("SELECT 1 FROM settings WHERE key='media-search-row-locator-v1'").get()).toBeUndefined();expect(db.prepare('SELECT searchable FROM media_fts').get()).toEqual({searchable:'old'});
 syncMediaSearchIndex(db,record('a','new'));expect(()=>db.transaction(()=>{syncMediaSearchIndex(db,record('a','not committed'));throw Error('rollback');})()).toThrow('rollback');
 expect(db.prepare('SELECT searchable FROM media_fts').get()).toEqual({searchable:'C:/new.jpg photo'});expect(db.pragma('foreign_key_check')).toEqual([]);
});
it('repairs stale locators after an older application replaces documents and reuses FTS rowids',()=>{
 setup();syncMediaSearchIndex(db,record('a'),true);syncMediaSearchIndex(db,record('b'),true);
 db.prepare("DELETE FROM media_fts WHERE media_id='a'").run();db.prepare("INSERT INTO media_fts(media_id,searchable) VALUES('a','legacy updated')").run();
 syncMediaSearchIndex(db,record('a','updated'));expect(db.prepare("SELECT COUNT(*) AS n FROM media_fts WHERE media_id='a'").get()).toEqual({n:1});expect(db.prepare("SELECT searchable FROM media_fts WHERE media_id='b'").get()).toEqual({searchable:'C:/b.jpg photo'});
 db.exec('DELETE FROM media_fts');db.prepare("INSERT INTO media_fts(media_id,searchable) VALUES('b','old b')").run();syncMediaSearchIndex(db,record('b'));syncMediaSearchIndex(db,record('a'));
 expect(db.prepare('SELECT COUNT(*) AS n FROM media_fts').get()).toEqual({n:2});expect(db.pragma('foreign_key_check')).toEqual([]);
});
