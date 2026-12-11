import {tagOccurrences,tagParents} from '@lumina/contracts';
import {matchesSearch} from './localized-search';
import type {Tag} from './media-types';

export type TagSuggestion=Tag&{key:string;path:string;pathIds:string[]};
export function tagSuggestionPaths(tags:Tag[]):TagSuggestion[]{return tagOccurrences(tags.filter(tag=>!tag.catalogHidden).sort((a,b)=>a.name.localeCompare(b.name)));}
export function tagParentsWithChildren(tags:readonly Tag[]){return new Set(tags.filter(tag=>!tag.catalogHidden).flatMap(tag=>tagParents(tag)));}
export function tagSearchSuggestions(paths:TagSuggestion[],query:string,preferences:{recentIds?:string[];order?:'recent'|'name';limit?:number}={}):TagSuggestion[]{
 // Browse roots first; a typed query can still reach any shared occurrence.
 return suggestTags(query.trim()?paths:paths.filter(tag=>tag.pathIds.length===1),query,{...preferences,limit:Infinity});
}
export function tagSearchChildren(tags:Tag[],pathIds:readonly string[]):Tag[]{
 const parent=pathIds.at(-1);if(!parent)return [];
 return tags.filter(tag=>!tag.catalogHidden&&(tag.parentIds??(tag.parentId?[tag.parentId]:[])).includes(parent)&&!pathIds.includes(tag.id)).map(tag=>({...tag,pathIds:[...pathIds,tag.id]}));
}
export function suggestTags(paths:TagSuggestion[],query:string,{recentIds=[],order='name',limit=Infinity,ordinaryOnly=false,allPathsChoice=false}:{allPathsChoice?:boolean;recentIds?:string[];order?:'recent'|'name';limit?:number;ordinaryOnly?:boolean}={}):TagSuggestion[]{
 const matching=paths.filter(tag=>(!ordinaryOnly||!tag.directory)&&(!query.trim()||[tag.name,tag.path,tag.englishName??'',...(tag.aliases??[])].some(value=>matchesSearch(value,query))));
 const rank=new Map(recentIds.map((id,index)=>[id,index]));
 if(order==='recent')matching.sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity)||a.name.localeCompare(b.name));
 // Limit distinct tags, then retain every matching path for those tags. A
 // second reference must not disappear just because the first filled a slot.
 const ids=new Set<string>();for(const tag of matching)if(ids.has(tag.id)||ids.size<limit)ids.add(tag.id);
 const result=matching.filter(tag=>ids.has(tag.id));
 if(allPathsChoice){const byId=new Map<string,TagSuggestion[]>();for(const tag of result){const rows=byId.get(tag.id)??[];rows.push(tag);byId.set(tag.id,rows);}for(const [id,rows] of byId)if(rows.length>1)result.push({...rows[0]!,key:`all:${id}`,path:`${rows[0]!.name}（所有路径）`,allPaths:true});}
 return result;
}
