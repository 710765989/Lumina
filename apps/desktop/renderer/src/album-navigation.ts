import type {Album} from './media-types';

/**
 * When a media item is referenced by both a generated parent album and one or
 * more descendants, the descendant is the useful place to open it. Keep only
 * the deepest associated albums; parallel albums at that same depth remain
 * selectable.
 */
export function nearestAlbumChoices<T extends {id:string}>(albums:Album[], choices:T[]):T[]{
  if(choices.length<2)return choices;
  const byId=new Map(albums.map(album=>[album.id,album]));
  const depth=(id:string)=>{
    let current=byId.get(id),value=0;const seen=new Set<string>();
    while(current&&!seen.has(current.id)){seen.add(current.id);value++;current=current.parentId?byId.get(current.parentId):undefined;}
    return value;
  };
  const scored=choices.map(choice=>({choice,value:depth(choice.id)}));
  const deepest=Math.max(...scored.map(row=>row.value));
  return scored.filter(row=>row.value===deepest).map(row=>row.choice);
}
