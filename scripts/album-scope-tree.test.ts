import {it,expect} from 'vitest';
import {albumScopeTree} from '../apps/desktop/renderer/src/album-scope-tree';
it('puts the selected album first regardless of id or name order and groups descendants under each parent',()=>{
 const rows=albumScopeTree([{id:'grand',name:'孙相册',parentId:'child2'},{id:'child10',name:'子10',parentId:'selected'},{id:'child2',name:'子2',parentId:'selected'},{id:'selected',name:'当前',parentId:null}],'selected');
 expect(rows.map(row=>row.id)).toEqual(['selected','child2','grand','child10']);expect(rows.map(row=>row.depth)).toEqual([0,1,2,1]);expect(rows.filter(row=>row.current).map(row=>row.id)).toEqual(['selected']);expect(rows[2].path).toBe('当前 / 子2 / 孙相册');
});
it('treats the selected child as the current scope root even if its original parent is outside the preview',()=>{
 const source=[{id:'child',name:'选择的子相册',parentId:'outside'},{id:'nested',name:'下级',parentId:'child'}],before=JSON.stringify(source);const rows=albumScopeTree(source,'child');expect(rows.map(row=>[row.id,row.depth,row.current])).toEqual([['child',0,true],['nested',1,false]]);expect(JSON.stringify(source)).toBe(before);
});
it('retains duplicate names as independent records and never repeats a row on malformed cycles',()=>{
 const rows=albumScopeTree([{id:'root',name:'同名',parentId:'child'},{id:'child',name:'同名',parentId:'root'}],'root');expect(rows).toHaveLength(2);expect(rows[0].current).toBe(true);
});
