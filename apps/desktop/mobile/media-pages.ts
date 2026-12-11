/** Merge overlapping pages by indexed identity, including duplicates inside
 * the first page. The server offset tracks received rows, not visible cards. */
export function mergeMediaPage<T extends {id:string}>(previous:readonly T[],incoming:readonly T[],reset=false):T[]{
 const result:T[]=[],positions=new Map<string,number>();
 for(const item of [...(reset?[]:previous),...incoming]){
  const position=positions.get(item.id);
  if(position===undefined){positions.set(item.id,result.length);result.push(item);}
  else result[position]=item;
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
