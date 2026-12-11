import {it,expect} from 'vitest';
import {mergeMediaPage,collapseMediaPairs} from '../apps/desktop/mobile/media-pages';
it('deduplicates the first page and overlapping subsequent pages while retaining newer metadata',()=>{
 const first=mergeMediaPage([],[{id:'a',name:'old'},{id:'a',name:'new'},{id:'b',name:'b'}],true);
 expect(first).toEqual([{id:'a',name:'new'},{id:'b',name:'b'}]);
 const next=mergeMediaPage(first,[{id:'b',name:'updated'},{id:'c',name:'c'},{id:'c',name:'c'}]);
 expect(next).toEqual([{id:'a',name:'new'},{id:'b',name:'updated'},{id:'c',name:'c'}]);
 expect(first[1].name).toBe('b');
 expect(mergeMediaPage(next,[{id:'d',name:'d'}],true)).toEqual([{id:'d',name:'d'}]);
});
it('keeps distinct indexed files even if their displayed filenames are identical',()=>{
 expect(mergeMediaPage([],[{id:'a',name:'same.jpg'},{id:'b',name:'same.jpg'}],true)).toHaveLength(2);
});
it('collapses recognized renamed companions only when their photo matches the current search',()=>{
 const photo={id:'photo',kind:'photo'},video={id:'clip',kind:'video'},other={id:'other',kind:'video'},pairs=new Map([['photo','clip']]);
 expect(collapseMediaPairs([photo,video,other],pairs)).toEqual([photo,other]);
 expect(collapseMediaPairs([video,other],pairs)).toEqual([video,other]);
 expect(collapseMediaPairs([photo,video,other],new Map())).toEqual([photo,video,other]);
});
