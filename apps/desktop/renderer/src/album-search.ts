import type { Album } from './media-types';
export const isVisibleAlbum=(album:Album)=>!album.hiddenByAlbum&&!album.encryptedAlbum&&!album.hiddenByVisibility&&(album.coverMode==='auto'||album.coverMode==='manual');

export function filterAlbums(albums: Album[], query: string, parentId: string | null) {
  // The overview searches albums; a selected album lists only its direct children.
  const term = query.trim().toLocaleLowerCase();
  return albums.filter((album) => {
    if (!isVisibleAlbum(album)) return false;
    if (parentId || !term) { if ((album.parentId ?? null) !== parentId) return false; }
    if (!term) return true;
    return `${album.name}\n${album.description}`.toLocaleLowerCase().includes(term);
  });
}
