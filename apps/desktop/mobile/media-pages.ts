/** Merge overlapping pages by indexed identity, including duplicates inside
 * the first page. The server offset tracks received rows, not visible cards. */
export function mergeMediaPage<T extends {id:string;sourceKey?:string}>(previous:readonly T[],incoming:readonly T[],reset=false):T[]{
 const result:T[]=[],positions=new Map<string,number>(),sources=new Map<string,number>();
 for(const item of [...(reset?[]:previous),...incoming]){
  const position=positions.get(item.id)??(item.sourceKey?sources.get(item.sourceKey):undefined);
  if(position===undefined){positions.set(item.id,result.length);if(item.sourceKey)sources.set(item.sourceKey,result.length);result.push(item);}
  else {const before=result[position]!;if(before.sourceKey&&before.sourceKey!==item.sourceKey&&sources.get(before.sourceKey)===position)sources.delete(before.sourceKey);positions.set(item.id,position);if(item.sourceKey)sources.set(item.sourceKey,position);result[position]={...item,id:before.id};}
 }
 return result;
}

/** Recognized renamed Live Photo pairs supplement the indexed same-name rule.
 * A video stays visible when its photo is outside this exact search scope. */
export function collapseMediaPairs<T extends {id:string;kind:string}>(items:T[],pairs:ReadonlyMap<string,string>):T[]{
 const photos=new Set(items.filter(item=>item.kind==='photo').map(item=>item.id)),companions=new Set<string>();
 for(const [photo,video] of pairs)if(photos.has(photo))companions.add(video);
 return companions.size?items.filter(item=>item.kind!=='video'||!companions.has(item.id)):items;
}
