import {afterEach,expect,it,vi} from 'vitest';
import {tagParentsWithChildren,tagSearchSuggestions,tagSearchChildren,tagSuggestionPaths,suggestTags} from '../apps/desktop/renderer/src/tag-suggestions';
import {setLanguage} from '../apps/desktop/renderer/src/i18n';
vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{}});
afterEach(()=>setLanguage('zh-CN'));
const tags=[{id:'a',name:'a'},{id:'b',name:'b'},{id:'c',name:'a1',englishName:'Shared',aliases:['共用'],parentIds:['a','b']}];
it('finds every reference to a shared tag while preserving a single underlying identity',()=>{
 const paths=tagSuggestionPaths(tags),rows=suggestTags(paths,'a1');expect(rows.map(row=>row.path)).toEqual(['a / a1（Shared）','b / a1（Shared）']);expect(new Set(rows.map(row=>row.key)).size).toBe(2);expect(new Set(rows.map(row=>row.id)).size).toBe(1);expect(tags[2].parentIds).toEqual(['a','b']);
});
it('matches the copied parent path, rather than just the canonical parent',()=>{
 const rows=suggestTags(tagSuggestionPaths(tags),'b').filter(row=>row.id==='c');expect(rows.map(row=>row.path)).toEqual(['b / a1（Shared）']);
});
it('retains all references of a selected tag even when distinct-tag suggestions are limited',()=>{
 const parents=Array.from({length:20},(_,index)=>({id:'p'+index,name:'parent'+index}));const rows=suggestTags(tagSuggestionPaths([...parents,{id:'shared',name:'child',parentIds:parents.map(row=>row.id)}]),'child',{limit:1});expect(rows).toHaveLength(20);expect(new Set(rows.map(row=>row.key)).size).toBe(20);
});
it('includes nested descendants and an additional root reference without duplicate keys',()=>{
 const rows=tagSuggestionPaths([...tags,{id:'d',name:'deep',parentIds:['c'],rootReference:true}]);expect(suggestTags(rows,'deep').map(row=>row.path)).toEqual(['a / a1（Shared） / deep','b / a1（Shared） / deep','deep']);
});
it('preserves recent selection priority and name ordering across references',()=>{
 const paths=tagSuggestionPaths(tags);expect(suggestTags(paths,'',{order:'recent',recentIds:['c'],limit:1}).map(row=>row.id)).toEqual(['c','c']);expect(suggestTags(paths,'',{order:'name'}).map(row=>row.id)).toEqual(['a','c','b','c']);
});
it('searches aliases on all references and keeps directory tags out of ordinary-only editing',()=>{
 const paths=tagSuggestionPaths([...tags,{id:'dir',name:'a1 directory',directory:true}]);expect(suggestTags(paths,'共用')).toHaveLength(2);expect(suggestTags(paths,'a1',{ordinaryOnly:true}).map(row=>row.id)).toEqual(['c','c']);
});
it('keeps language-specific matching for every reference',()=>{
 const paths=tagSuggestionPaths([{id:'a',name:'a'},{id:'b',name:'b'},{id:'c',name:'人像',parentIds:['a','b']},{id:'j',name:'ねこ',parentIds:['a','b']}]);expect(suggestTags(paths,'rx')).toHaveLength(2);setLanguage('en');expect(suggestTags(paths,'rx')).toHaveLength(0);setLanguage('ja');expect(suggestTags(paths,'neko')).toHaveLength(2);
});

it('offers a separate explicit all-path choice without changing occurrence IDs',()=>{
 const rows=suggestTags(tagSuggestionPaths(tags),'a1',{allPathsChoice:true});expect(rows.filter(row=>!row.allPaths).map(row=>row.pathIds)).toEqual([['a','c'],['b','c']]);expect(rows.find(row=>row.allPaths)).toMatchObject({id:'c',key:'all:c',path:'a1（所有路径）'});
});

it('browses only roots and expands children along the hovered reference without an all-path choice',()=>{
 const paths=tagSuggestionPaths(tags),roots=tagSearchSuggestions(paths,'');expect(roots.map(row=>row.pathIds)).toEqual([['a'],['b']]);expect(roots.some(row=>row.allPaths)).toBe(false);
 expect(tagSearchChildren(tags,['b']).map(row=>row.pathIds)).toEqual([['b','c']]);expect(tagSearchSuggestions(paths,'a1').map(row=>row.pathIds)).toEqual([['a','c'],['b','c']]);expect(tagSearchSuggestions(paths,'a1').some(row=>row.allPaths)).toBe(false);
});
it('keeps every parent browsable and excludes hidden descendants from search flyouts',()=>{
 const roots=Array.from({length:18},(_,index)=>({id:'root'+index,name:'root'+index}));expect(tagSearchSuggestions(tagSuggestionPaths(roots),'',{limit:8})).toHaveLength(18);
 expect(tagSearchChildren([...tags,{id:'secret',name:'secret',parentIds:['b'],catalogHidden:true}],['b']).map(row=>row.id)).toEqual(['c']);
});
it('retains all search/edit/directory matches beyond the previous eight or ten suggestions',()=>{
 const many=Array.from({length:123},(_,index)=>({id:'tag'+index,name:'match'+String(index).padStart(3,'0'),directory:index%2===0})),paths=tagSuggestionPaths(many);
 expect(tagSearchSuggestions(paths,'match',{limit:8})).toHaveLength(123);expect(suggestTags(paths,'match')).toHaveLength(123);
 expect(suggestTags(paths,'match',{ordinaryOnly:true,allPathsChoice:true})).toHaveLength(61);expect(suggestTags(paths.filter(tag=>tag.directory),'match')).toHaveLength(62);
 expect(suggestTags(paths,'match').at(-1)?.name).toBe('match122');
});
it('offers scope switching only for tags with visible children, including shared and legacy parent references',()=>{
 const parents=tagParentsWithChildren([...tags,{id:'deep',name:'deep',parentId:'c'},{id:'secret',name:'secret',parentIds:['hidden-parent'],catalogHidden:true}]);
 expect([...parents].sort()).toEqual(['a','b','c']);expect(parents.has('deep')).toBe(false);expect(parents.has('hidden-parent')).toBe(false);
});
