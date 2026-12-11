import {expect,it} from 'vitest';
import {albumAccessOptions,effectiveAlbumRule,setAllAlbumAccess,setAlbumAccessBranch,visibleAlbumAccessRows} from '../apps/desktop/renderer/src/album-access-options';
import {filterAlbums} from '../apps/desktop/renderer/src/album-search';
import type {Album} from '../apps/desktop/renderer/src/media-types';
import {selectedAlbumScope} from '../packages/contracts/src/album-access';
const albums=[
 {id:'b',name:'子相册',description:'',coverMode:'auto',parentId:'a'},
 {id:'a',name:'父相册',description:'',coverMode:'auto',kind:'folder'},
 {id:'hidden',name:'已隐藏智能相册',description:'',coverMode:'auto',hiddenByVisibility:true,kind:'smart'},
 {id:'c',name:'另一相册',description:'',coverMode:'manual'},
] as Album[];
it('grants only the selected child and marks its parent as navigation without opening siblings',()=>{
 const rows=[...albums,{id:'sibling',name:'截图',parentId:'a'}] as Album[];
 const rules=setAlbumAccessBranch(rows,[],'b','view',true,'selected');
 expect(effectiveAlbumRule(rows,rules,'b','selected').view).toBe(true);expect(effectiveAlbumRule(rows,rules,'a','selected').view).toBe(false);expect(effectiveAlbumRule(rows,rules,'sibling','selected').view).toBe(false);
 expect([...selectedAlbumScope(rows,rules).allowed]).toEqual(['b']);expect([...selectedAlbumScope(rows,rules).navigation]).toEqual(['a']);
 const inherited=effectiveAlbumRule(rows,[{albumId:'a',view:true,export:true}],'b','selected');expect(inherited).toMatchObject({view:true,export:true});
 const changed=setAlbumAccessBranch(rows,[{albumId:'a',view:true,export:true}],'b','export',false,'selected');expect(effectiveAlbumRule(rows,changed,'b','selected')).toMatchObject({view:true,export:false});
});
it('uses the album page visibility rule and shows parents followed by children with their full paths',()=>{
 expect(albumAccessOptions(albums).map(row=>[row.album.id,row.path])).toEqual([['a','父相册'],['b','父相册 / 子相册'],['c','另一相册']]);
 const visible=albumAccessOptions(albums).map(row=>row.album.id).sort();expect(visible).toEqual([...filterAlbums(albums,'',null),...filterAlbums(albums,'','a')].map(row=>row.id).sort());
 expect(albumAccessOptions(albums,'父相册').map(row=>row.album.id)).toEqual(['a','b']);expect(albumAccessOptions(albums,'已隐藏')).toEqual([]);expect(albumAccessOptions(albums,'已隐藏',true)[0]?.available).toBe(false);
});
it('shows effective inherited restrictions and does not allow child overrides to bypass parent denial',()=>{
 expect(effectiveAlbumRule(albums,[{albumId:'a',view:false,export:false},{albumId:'b',view:true,export:true}],'b')).toEqual({view:false,export:false,inherited:true});
 expect(effectiveAlbumRule(albums,[{albumId:'a',view:true,export:false}],'b')).toEqual({view:true,export:false,inherited:true});
 expect(effectiveAlbumRule(albums,[],'b')).toEqual({view:true,export:true,inherited:false});
});
it('selects and clears all permissions atomically including child and temporarily hidden albums',()=>{
 const rules=[{albumId:'a',view:false,export:false},{albumId:'unknown',view:false,export:false}];
 const selected=setAllAlbumAccess(albums,rules,true);
 for(const album of albums)expect(effectiveAlbumRule(albums,selected,album.id)).toMatchObject({view:true,export:true});
 const cleared=setAllAlbumAccess(albums,selected,false);
 for(const album of albums)expect(effectiveAlbumRule(albums,cleared,album.id)).toMatchObject({view:false,export:false});
 expect(cleared.find(rule=>rule.albumId==='unknown')).toEqual(rules[1]);
});

it('opens the ancestor route when granting a child after clearing, without granting siblings',()=>{
 const tree=[...albums,{id:'sibling',name:'同级',parentId:'a',kind:'ordinary',description:'',coverMode:'auto'}] as Album[];
 let rules=setAllAlbumAccess(tree,[],false);rules=setAlbumAccessBranch(tree,rules,'b','view',true);
 expect(effectiveAlbumRule(tree,rules,'b').view).toBe(true);expect(effectiveAlbumRule(tree,rules,'a').view).toBe(true);expect(effectiveAlbumRule(tree,rules,'sibling').view).toBe(false);
 rules=setAlbumAccessBranch(tree,rules,'a','view',true);expect(effectiveAlbumRule(tree,rules,'sibling').view).toBe(true);
 rules=setAlbumAccessBranch(tree,rules,'a','view',false);expect(effectiveAlbumRule(tree,rules,'b').view).toBe(false);expect(effectiveAlbumRule(tree,rules,'b').export).toBe(false);
 rules=setAlbumAccessBranch(tree,rules,'b','export',true);expect(effectiveAlbumRule(tree,rules,'b')).toMatchObject({view:true,export:true});expect(effectiveAlbumRule(tree,rules,'sibling').view).toBe(false);
});
it('collapses subtrees and reveals matching children with their ancestor paths during search',()=>{
 expect(visibleAlbumAccessRows(albums,'',new Set(['a'])).map(row=>row.album.id)).toEqual(['a','c']);
 expect(visibleAlbumAccessRows(albums,'子相册',new Set(['a'])).map(row=>row.album.id)).toEqual(['a','b']);
});
