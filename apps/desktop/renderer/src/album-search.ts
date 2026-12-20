import type { Album } from './media-types';
export const isVisibleAlbum=(album:Album)=>!album.hiddenByAlbum&&!album.encryptedAlbum&&!album.hiddenByVisibility&&(album.coverMode==='auto'||album.coverMode==='manual');

export function filterAlbumNames(albums:Album[],query:string){
  const term=query.trim().toLocaleLowerCase();
  if(!term)return albums;
  const exact:Album[]=[],partial:Album[]=[];
  for(const album of albums){
    const name=album.name.toLocaleLowerCase();
    if(name===term)exact.push(album);
    else if(name.includes(term))partial.push(album);
  }
  return exact.length?exact:partial;
}

export function filterAlbums(albums:Album[],query:string,parentId:string|null){
  // An overview search can find albums at any level. Inside an album, only
  // its immediate children are in scope.
  const searchTree=parentId===null&&Boolean(query.trim());
  return filterAlbumNames(albums.filter(album=>isVisibleAlbum(album)&&(searchTree||(album.parentId??null)===parentId)),query);
}
