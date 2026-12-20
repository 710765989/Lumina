type BrowseAlbum={id:string;parentId?:string|null;kind?:string;mediaCount?:number};

// The input is the catalog already filtered for the current account. A parent
// with visible media anywhere below it must remain available as a navigation path.
export function albumsWithVisibleMedia(albums:readonly BrowseAlbum[]):Set<string>{
 const byId=new Map(albums.map(album=>[album.id,album]));
 const populated=new Set<string>();
 for(const album of albums){
  if(album.kind==='folder'||album.mediaCount===0)continue;
  let current:BrowseAlbum|undefined=album;
  while(current&&!populated.has(current.id)){
   populated.add(current.id);
   current=current.parentId?byId.get(current.parentId):undefined;
  }
 }
 return populated;
}
