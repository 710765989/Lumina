type AlbumScopeRow={id:string;name:string;parentId:string|null};
export function albumScopeTree<T extends AlbumScopeRow>(albums:T[],selectedId:string){
 const children=new Map<string,T[]>();for(const album of albums)if(album.parentId){const rows=children.get(album.parentId)??[];rows.push(album);children.set(album.parentId,rows);}
 const seen=new Set<string>(),result:Array<T&{depth:number;path:string;current:boolean}>=[];
 const compare=(a:T,b:T)=>a.name.localeCompare(b.name,undefined,{numeric:true})||a.id.localeCompare(b.id);
 function visit(album:T,names:string[],depth:number){if(seen.has(album.id))return;seen.add(album.id);const path=[...names,album.name];result.push({...album,depth,path:path.join(' / '),current:album.id===selectedId});for(const child of [...(children.get(album.id)??[])].sort(compare))visit(child,path,depth+1);}
 const selected=albums.find(album=>album.id===selectedId);if(selected)visit(selected,[],0);
 for(const album of [...albums].sort(compare))if(!seen.has(album.id))visit(album,[],0);
 return result;
}
