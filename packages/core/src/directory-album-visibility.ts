import {stat} from 'node:fs/promises';
import path from 'node:path';
import {albumPrivacyScope,queryRevision,type LuminaDatabase} from '@lumina/storage';

// Check metadata only for empty, automatically managed children. Never walk the
// tree, delete album records, or treat an offline/denied root as a deletion.
export async function existingDirectoryAlbums<T extends {id:string;parentId?:string|null;mediaCount?:number}>(db:LuminaDatabase,albums:T[]):Promise<T[]>{
 const byId=new Map(albums.map(album=>[album.id,album]));
 const bindings=(db.prepare(`SELECT d.album_id AS id,d.relative_path AS relative,l.id AS rootId,l.absolute_path AS root,l.enabled
 FROM directory_albums d JOIN library_roots l ON l.id=d.root_id WHERE d.relative_path<>''`).all() as {id:string;relative:string;rootId:string;root:string;enabled:number}[])
 .filter(row=>row.enabled&&byId.has(row.id)&&byId.get(row.id)?.mediaCount===0);
 const roots=new Map<string,Promise<boolean>>(),missing=new Set<string>();let next=0;
 async function worker(){while(next<bindings.length){const row=bindings[next++]!;let online=roots.get(row.rootId);if(!online){online=stat(row.root).then(info=>info.isDirectory(),()=>false);roots.set(row.rootId,online);}if(!await online)continue;
   const target=path.resolve(row.root,row.relative),relative=path.relative(row.root,target);if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))continue;
   try{if(!(await stat(target)).isDirectory())missing.add(row.id);}catch(error){if(['ENOENT','ENOTDIR'].includes((error as NodeJS.ErrnoException).code??''))missing.add(row.id);}
 }}
 await Promise.all(Array.from({length:Math.min(8,bindings.length)},worker));
 // Keep a parent if it still organizes a retained child, including manual albums.
 let changed=true;while(changed){changed=false;for(const album of albums)if(album.parentId&&missing.has(album.parentId)&&!missing.has(album.id)){missing.delete(album.parentId);changed=true;}}
 return missing.size?albums.filter(album=>!missing.has(album.id)):albums;
}

// Use the same missing-directory rule for privacy previews and the operation
// itself. Manual, offline and encrypted albums must retain their relationships.
export async function managedAlbumPrivacyScope(db:LuminaDatabase,id:string){
 for(let attempt=0;attempt<3;attempt++){
  const revision=queryRevision(db),original=albumPrivacyScope(db,id),encrypted=new Set((db.prepare('SELECT album_id AS id FROM album_privacy WHERE vault_group_id IS NOT NULL').all() as {id:string}[]).map(row=>row.id));
  const rows=original.albums.map(album=>({id:album.id,parentId:album.parent_id,mediaCount:album.id===id||encrypted.has(album.id)?Math.max(1,album.mediaCount):album.mediaCount}));
  const existing=await existingDirectoryAlbums(db,rows);
  if(queryRevision(db)!==revision)continue;
  return existing.length===rows.length?original:albumPrivacyScope(db,id,existing.map(row=>row.id));
 }
 throw new Error('相册内容已变化，请重新确认');
}
