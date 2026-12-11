import {it,expect} from 'vitest';
import {openDatabase} from '@lumina/storage';
import {libraryChange,libraryContentChanged,libraryViewChanged} from '@lumina/contracts';
import {createLibraryChangeReader} from './library-change.js';
it('separates progress/cache bookkeeping from actual library and preference changes',()=>{
 const db=openDatabase(':memory:');try{const read=createLibraryChangeReader(db);expect(read()).toEqual({contentChanged:true,preferencesChanged:true,resultsChanged:true});
 db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('job','thumbnail','running',20)").run();for(let i=0;i<20;i++){db.prepare("UPDATE tasks SET processed=? WHERE id='job'").run(i);db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('cache-inventory-revision',?)").run(JSON.stringify(i));expect(libraryViewChanged(read())).toBe(false);}
 db.prepare("INSERT INTO settings(key,value_json) VALUES('tag-search-order','\"name\"')").run();expect(read()).toEqual({contentChanged:false,preferencesChanged:true,resultsChanged:false});expect(libraryViewChanged(read())).toBe(false);
 db.prepare("INSERT INTO tags(id,name) VALUES('tag','new')").run();expect(read()).toEqual({contentChanged:true,preferencesChanged:false,resultsChanged:false});expect(libraryContentChanged(read())).toBe(false);
 db.prepare("UPDATE tags SET name='changed' WHERE id='tag'").run();expect(libraryContentChanged(read())).toBe(true);
 db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('similar','similar','running',20)").run();expect(read()).toEqual({contentChanged:false,preferencesChanged:false,resultsChanged:true});db.prepare("UPDATE tasks SET status='completed',processed=total WHERE id='similar'").run();expect(read().resultsChanged).toBe(true);
 }finally{db.close();}
});
it('falls back to a full refresh for legacy, missing and malformed notifications',()=>{
 for(const value of [undefined,null,{},false,{contentChanged:false},{contentChanged:'false',preferencesChanged:false}]){const parsed=libraryChange(value);expect(parsed).toBeUndefined();expect(libraryContentChanged(parsed)).toBe(true);expect(libraryViewChanged(parsed)).toBe(true);}
 const progress=libraryChange({contentChanged:false,preferencesChanged:false});expect(libraryViewChanged(progress)).toBe(false);expect(libraryContentChanged(libraryChange({contentChanged:false,preferencesChanged:true}))).toBe(false);
});
