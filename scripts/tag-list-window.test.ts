import {expect,it} from 'vitest';
import {tagListBatchSize,tagListWindow} from '../apps/desktop/renderer/src/tag-list-window';

it('reveals every result in successive windows without omitting or repeating items',()=>{
 const items=Array.from({length:123},(_,id)=>id),seen:number[]=[];let previous=0;
 for(let requested=tagListBatchSize;requested<items.length+tagListBatchSize;requested+=tagListBatchSize){const count=tagListWindow(items.length,requested);seen.push(...items.slice(previous,count));previous=count;}
 expect(seen).toEqual(items);expect(new Set(seen).size).toBe(123);
});
it('includes keyboard targets beyond the first window and bounds filtered/empty results',()=>{
 expect(tagListWindow(123,40,40)).toBe(80);expect(tagListWindow(123,40,122)).toBe(123);expect(tagListWindow(7,80)).toBe(7);expect(tagListWindow(0,40)).toBe(0);expect(tagListWindow(123,40)).toBe(40);
});
