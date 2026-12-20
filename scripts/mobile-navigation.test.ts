import {describe,expect,it} from 'vitest';
import {firstLocation,parentAlbumLocation,parentTagLocation,rootHistoryDistance,type AlbumRouteItem} from '../apps/desktop/mobile/mobile-navigation';

describe('mobile category back navigation',()=>{
 const albums:AlbumRouteItem[]=[
  {id:'a',name:'A',parentId:null},
  {id:'b',name:'B',parentId:'a'},
 ];
 it('returns from a nested album to its parent folder',()=>{
  expect(parentAlbumLocation({...firstLocation(),albumParent:'b',top:580},albums)).toEqual({...firstLocation(),albumParent:'a',top:0});
 });
 it('preserves the stored scroll position when returning to a previously visited parent',()=>{
  const previous={...firstLocation(),albumParent:'a',top:640};
  expect(parentAlbumLocation({...firstLocation(),albumParent:'b',top:90},albums,previous)).toEqual(previous);
 });
 it('returns from a scoped album to the parent album selection',()=>{
  expect(parentAlbumLocation({...firstLocation(),scope:{type:'album',id:'b',name:'B'},top:220},albums)).toEqual({...firstLocation(),scope:{type:'album',id:'a',name:'A'},albumParent:null,top:0});
 });
 it('returns from a root album scope to the album selection page',()=>{
  expect(parentAlbumLocation({...firstLocation(),scope:{type:'album',id:'a',name:'A'}},albums)).toEqual(firstLocation());
 });
 it('skips the remaining in-app history entries when leaving a root page',()=>{
  expect(rootHistoryDistance(0)).toBe(1);
  expect(rootHistoryDistance(3)).toBe(4);
 });
 it('returns from a top-level tag to the tag selector and from a nested tag to its parent',()=>{
  const selector={...firstLocation(),top:420};
  const parentTag={...firstLocation(),scope:{type:'tag' as const,id:'a',name:'A'}};
  expect(parentTagLocation('tags',selector)).toEqual(selector);
  expect(parentTagLocation('tags',parentTag)).toEqual(parentTag);
  expect(parentTagLocation('albums',parentTag)).toEqual(firstLocation());
 });
});
