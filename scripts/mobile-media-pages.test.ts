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

it('collapses four index aliases of one source while preserving distinct same-name sources and stable selection IDs',()=>{
 const aliases=[0,1,2,3].map(i=>({id:'alias-'+i,sourceKey:'one-file',name:'same.mp4'}));
 const first=mergeMediaPage([],aliases.slice(0,2),true);
 const next=mergeMediaPage(first,[...aliases.slice(2),{id:'independent',sourceKey:'other-file',name:'same.mp4'}]);
 expect(next).toEqual([{id:'alias-0',sourceKey:'one-file',name:'same.mp4'},{id:'independent',sourceKey:'other-file',name:'same.mp4'}]);
 expect(mergeMediaPage(next,[{id:'alias-0',sourceKey:'renamed-file',name:'renamed.mp4'},{id:'new-old-path',sourceKey:'one-file',name:'same.mp4'}])).toHaveLength(3);
});
