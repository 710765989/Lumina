import {useMemo} from 'react';
import type {TagFilter} from '@lumina/contracts';
import {ActionButton} from './ActionControls';
import {TagAutocomplete} from './TagAutocomplete';
import {useTagSearch} from './localized-search';
import {suggestTags,tagSuggestionPaths} from './tag-suggestions';
import type {Tag} from './media-types';
import {t} from './i18n';

export type AlbumTagChoice=TagFilter&{legacy?:boolean};
export function albumTagChoiceKey(choice:AlbumTagChoice){
 return JSON.stringify([choice.tagId,choice.pathIds,Boolean(choice.exact),Boolean(choice.legacy)]);
}

export function AlbumTagField({label,tags,selected,query,onQuery,onChange,onCreate,ordinaryOnly,disabled=false}:{
 label:string;tags:Tag[];selected:AlbumTagChoice[];query:string;onQuery:(query:string)=>void;
 onChange:(choices:AlbumTagChoice[])=>void;onCreate:(name:string,parent?:Tag)=>void;
 ordinaryOnly:boolean;disabled?:boolean;
}){
 const byId=useMemo(()=>new Map(tags.map(tag=>[tag.id,tag])),[tags]);
 const allowed=useMemo(()=>tags.filter(tag=>!tag.blocked&&!tag.catalogHidden&&(!ordinaryOnly||!tag.directory))
  .sort((a,b)=>a.name.localeCompare(b.name)),[tags,ordinaryOnly]);
 const occurrences=useMemo(()=>{
  const ids=new Set(allowed.map(tag=>tag.id));
  return tagSuggestionPaths(tags).filter(tag=>tag.pathIds.every(id=>ids.has(id)));
 },[tags,allowed]);
 const readingRevision=useTagSearch(occurrences);
 const suggestions=useMemo(()=>suggestTags(occurrences,query,{allPathsChoice:true}),[occurrences,query,readingRevision]);
 function pick(name:string,pathIds?:string[],allPaths?:boolean){
  const tag=pathIds?byId.get(pathIds.at(-1)!):allowed.find(tag=>tag.name===name);
  if(!tag){onCreate(name);return;}
  if(!pathIds&&!allPaths){
   const exact=occurrences.filter(row=>row.id===tag.id);
   if(exact.length!==1){onQuery(tag.name);return;}
   pathIds=exact[0]!.pathIds;
  }
  const choice:AlbumTagChoice={tagId:tag.id,...(pathIds?{pathIds}:{legacy:true})};
  const key=albumTagChoiceKey(choice);
  if(!selected.some(row=>albumTagChoiceKey(row)===key))onChange([...selected,choice]);
  onQuery('');
 }
 return <div className="album-tag-field" role="group" aria-label={label}>
  <div className="album-tag-input-row">
   <TagAutocomplete label={label} placeholder={t('搜索或输入标签…')} autoFocus={false}
    value={query} onChange={onQuery} onCommit={pick} suggestions={suggestions} allTags={allowed}
    onCreateChild={tag=>onCreate('',tag)} canCreateChild={tag=>!tag.directory} disabled={disabled}/>
   <ActionButton type="button" className="ghost" disabled={disabled} onClick={()=>onCreate(query.trim())}>{t('新建标签')}</ActionButton>
  </div>
  {selected.length>0&&<div className="dialog-tag-list">
   {selected.map(choice=>{
    const key=albumTagChoiceKey(choice);
    const name=choice.pathIds?choice.pathIds.map(id=>byId.get(id)?.name??t('已删除标签')).join(' > '):
     (byId.get(choice.tagId)?.name??t('已删除标签'))+t('（所有路径）');
    return <span className="dialog-tag" key={key} title={name}>
     <span className="dialog-tag-name">#{name}</span>
     <ActionButton type="button" disabled={disabled} aria-label={t('从此设置移除标签 {0}',[name])}
      onClick={()=>onChange(selected.filter(row=>albumTagChoiceKey(row)!==key))}>×</ActionButton>
    </span>;
   })}
  </div>}
 </div>;
}
