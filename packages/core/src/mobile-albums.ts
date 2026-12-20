import {albumCatalogHiding,queryRevision,type LuminaDatabase} from '@lumina/storage';
import type {AccountReader} from './account-reader.js';
import {existingDirectoryAlbums} from './directory-album-visibility.js';

// Use the same filtered tree for controls and mutations. A navigation-only
// ancestor can lead to an authorized album, but cannot itself be edited.
export async function mobileAlbums(db:LuminaDatabase,reader:AccountReader){
 const revision=queryRevision(db);
 const rows=await existingDirectoryAlbums(db,await reader.albums());
 if(!reader.db.open||!db.open||revision!==queryRevision(db))throw Error('图库内容已变化，请重试');
 reader.refresh();
 const visible=albumCatalogHiding(reader.db,rows).filter(row=>!row.hiddenByVisibility&&reader.albumVisible(row.id));
 const ids=new Set(visible.map(row=>row.id)),children=new Map<string,number>();
 const managed=new Set((db.prepare('SELECT album_id AS id FROM directory_albums').all() as {id:string}[]).map(row=>row.id));
 for(const row of visible)if(row.parentId)children.set(row.parentId,(children.get(row.parentId)??0)+1);
 return {items:visible.map(row=>({
  id:row.id as string,name:row.name as string,kind:row.kind as string,parentId:ids.has(row.parentId)?row.parentId as string:null,
  mediaCount:row.mediaCount as number,childCount:children.get(row.id)??0,
  navigationOnly:Boolean(row.navigationOnly),managed:managed.has(row.id),
  manualCover:Boolean(row.manualCoverMediaId),coverId:row.cover&&reader.visible(row.cover.id)?row.cover.id as string:null
 }))};
}
