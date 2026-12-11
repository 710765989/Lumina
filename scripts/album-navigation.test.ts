import {expect,it} from 'vitest';
import {nearestAlbumChoices} from '../apps/desktop/renderer/src/album-navigation';
import type {Album} from '../apps/desktop/renderer/src/media-types';

const albums=[
  {id:'root',name:'旅行',description:'',coverMode:'auto',parentId:null},
  {id:'child',name:'京都',description:'',coverMode:'auto',parentId:'root'},
  {id:'sibling',name:'大阪',description:'',coverMode:'auto',parentId:'root'},
  {id:'grandchild',name:'神社',description:'',coverMode:'auto',parentId:'child'},
] as Album[];

it('keeps only the deepest associated album when parent and descendant both contain media',()=>{
  expect(nearestAlbumChoices(albums,[{id:'root'},{id:'child'}]).map(row=>row.id)).toEqual(['child']);
});

it('keeps parallel nearest albums selectable',()=>{
  expect(nearestAlbumChoices(albums,[{id:'root'},{id:'child'},{id:'sibling'}]).map(row=>row.id)).toEqual(['child','sibling']);
});

it('preserves choices when album metadata is unavailable',()=>{
  expect(nearestAlbumChoices(albums,[{id:'unknown-a'},{id:'unknown-b'}]).map(row=>row.id)).toEqual(['unknown-a','unknown-b']);
});
