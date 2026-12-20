import {expect,it} from 'vitest';
import {albumsWithVisibleMedia} from '../packages/contracts/src/album-browser';
import {filterAlbums} from '../apps/desktop/renderer/src/album-search';
import type {Album} from '../apps/desktop/renderer/src/media-types';

const albums=[
  {id:'root',name:'旅行',description:'海边照片',coverMode:'auto',hiddenByVisibility:false},
  {id:'child',name:'京都',description:'春季行程',coverMode:'auto',parentId:'root',hiddenByVisibility:false},
  {id:'hidden',name:'私人旅行',description:'',coverMode:'auto',hiddenByVisibility:true},
] as Album[];

it('searches visible albums by its own name across levels, ignoring descriptions and directory paths',()=>{
  expect(filterAlbums(albums,'京都',null).map(album=>album.id)).toEqual(['child']);
  expect(filterAlbums(albums,'海边',null)).toEqual([]);
  expect(filterAlbums(albums,'旅行',null).map(album=>album.id)).toEqual(['root']);
});

it('shows only direct children when the album search is empty',()=>{
  expect(filterAlbums(albums,'',null).map(album=>album.id)).toEqual(['root']);
  expect(filterAlbums(albums,'','root').map(album=>album.id)).toEqual(['child']);
});

it('does not mix media records into album search results and scopes child searches to direct children',()=>{
  const mixed=[...albums,{id:'media',name:'旅行.jpg',absolutePath:'C:/旅行.jpg',kind:'photo'}] as Album[];
  expect(filterAlbums(mixed,'旅行',null).map(album=>album.id)).toEqual(['root']);
  expect(filterAlbums(mixed,'旅行','root').map(album=>album.id)).toEqual([]);
  expect(filterAlbums(mixed,'京都','root').map(album=>album.id)).toEqual(['child']);
  expect(filterAlbums(mixed,'春季','root')).toEqual([]);
  expect(filterAlbums(mixed,'京都','other').map(album=>album.id)).toEqual([]);
});

it('returns the exact name once instead of including its parents or related paths',()=>{
  const folders=[
    {id:'top',name:'京都照片总集',description:'目录相册 · C:/京都',coverMode:'auto'},
    {id:'actual',name:'京都',description:'目录相册 · C:/相册/京都',coverMode:'auto',parentId:'top'},
    {id:'leaf',name:'车站',description:'目录相册 · C:/相册/京都/车站',coverMode:'auto',parentId:'actual'},
  ] as Album[];
  expect(filterAlbums(folders,' 京都 ',null).map(album=>album.id)).toEqual(['actual']);
  expect(filterAlbums(folders,'京都','top').map(album=>album.id)).toEqual(['actual']);
  expect(filterAlbums(folders,'京都','actual')).toEqual([]);
  expect(filterAlbums(folders,'京都照',null).map(album=>album.id)).toEqual(['top']);
});

it('keeps grandchildren and unrelated matches out of direct child search results',()=>{
 const rows=[...albums,{id:'grandchild',name:'京都远足',description:'',coverMode:'auto',parentId:'child'},{id:'other',name:'京都其他',description:'',coverMode:'auto'}] as Album[];
 expect(filterAlbums(rows,'京都','root').map(album=>album.id)).toEqual(['child']);
 expect(filterAlbums(rows,'','child').map(album=>album.id)).toEqual(['grandchild']);
});

it('keeps only populated branches in the catalog already allowed for the viewer',()=>{
 const rows=[
  {id:'parent',kind:'folder',mediaCount:0},
  {id:'empty-child',parentId:'parent',mediaCount:0},
  {id:'bridge',parentId:'parent',kind:'folder',mediaCount:0},
  {id:'visible',parentId:'bridge',mediaCount:2},
  {id:'unknown',parentId:'parent'},
  {id:'empty-root',mediaCount:0},
 ];
 expect(albumsWithVisibleMedia(rows)).toEqual(new Set(['visible','bridge','parent','unknown']));
 expect(albumsWithVisibleMedia(rows.filter(row=>row.id!=='visible'&&row.id!=='unknown')).size).toBe(0);
});
