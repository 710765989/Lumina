import {TagSearchSuggestions,type TagSearchMenuHandle} from './TagSearchSuggestions';
import {tagParentsWithChildren,tagSearchSuggestions,tagSuggestionPaths} from './tag-suggestions';
import {useTagSearch} from './localized-search';
import {t} from './i18n';
import {useLibraryFormats} from './useLibraryFormats';
import {SearchChip} from './SearchChip';
import {ActionButton} from './ActionControls';
import {useEffect,useMemo,useRef,useState} from 'react';
import {tagLabel} from '@lumina/contracts';
import {useDismissableLayer} from './useDismissableLayer';
import type {Tag} from './media-types';
import {SearchTypeMenu,useSearchTypes,extensionSuggestions,normalizeExtension,type SearchType} from './SearchTypeMenu';
export type MediaFilters={tagFilters?:import('@lumina/contracts').TagFilter[];excludeTagFilters?:import('@lumina/contracts').TagFilter[];searchLanguage?:'zh-CN'|'en'|'ja';query?:string;fileNames?:string[];excludeFileNames?:string[];extensions?:string[];tagNames?:string[];excludeTagNames?:string[];untaggedOnly?:boolean;excludeUntagged?:boolean};
type Mode=SearchType;
const modes:{type:Mode;label:string}[]=[{type:'tag',label:'标签包含'},{type:'excludeTag',label:'标签排除'},{type:'file',label:'文件名包含'},{type:'excludeFile',label:'文件名不包含'},{type:'extension',label:'文件格式'}];
type Chip={pathIds?:string[];exact?:boolean;id:string;type:Mode;value:string;untagged?:boolean;tagId?:string};
export function CollectionSearch({tags,onChange,hiddenOnly=false}:{hiddenOnly?:boolean;tags:Tag[];onChange:(value:MediaFilters)=>void}){
 const tagPaths=useMemo(()=>tagSuggestionPaths(tags),[tags]);
 const parentTags=useMemo(()=>tagParentsWithChildren(tags),[tags]);
 const searchRevision=useTagSearch(tagPaths);
 const [chips,setChips]=useState<Chip[]>([]),[input,setInput]=useState(''),[mode,setMode]=useState<Mode|null>(null),[open,setOpen]=useState(false),[index,setIndex]=useState(0),[files,setFiles]=useState<{name:string;count:number}[]>([]),[recent,setRecent]=useState<string[]>([]);
 const fileQuery=mode?'':input.trim();
 const formats=useLibraryFormats(open&&mode==='extension',hiddenOnly);
 const types=useSearchTypes(choose,tagged=>commit(t("无"),true,tagged?'excludeTag':'tag'));
 const tagSearchMenu=useRef<TagSearchMenuHandle>(null),tagSearchSubmenu=useRef<HTMLDivElement>(null);
 const root=useRef<HTMLDivElement>(null),field=useRef<HTMLInputElement>(null),change=useRef(onChange);change.current=onChange;useDismissableLayer(open,()=>setOpen(false),[root,tagSearchSubmenu]);
 const chipValue=(chip:Chip)=>chip.pathIds?chip.pathIds.map(id=>tags.find(tag=>tag.id===id)?.name??'').join(' > '):chip.tagId?(tags.find(tag=>tag.id===chip.tagId)?.name??chip.value):chip.value;
 const filters=useMemo(()=>{const result:MediaFilters={searchLanguage:searchRevision.split(':')[0] as 'zh-CN'|'en'|'ja'};for(const [key,type] of [['fileNames','file'],['excludeFileNames','excludeFile'],['extensions','extension'],['tagNames','tag'],['excludeTagNames','excludeTag']] as const){const values=chips.filter(chip=>chip.type===type&&!chip.untagged&&!chip.pathIds).map(chip=>chipValue(chip));if(values.length)result[key]=values;}if(fileQuery&&!result.fileNames?.includes(fileQuery))result.fileNames=[...(result.fileNames??[]),fileQuery];for(const [key,type] of [['tagFilters','tag'],['excludeTagFilters','excludeTag']] as const){const selected=chips.filter(chip=>chip.type===type&&chip.pathIds).map(chip=>({tagId:chip.tagId!,pathIds:chip.pathIds,exact:chip.exact}));if(selected.length)result[key]=selected;}if(chips.some(chip=>chip.type==='tag'&&chip.untagged))result.untaggedOnly=true;if(chips.some(chip=>chip.type==='excludeTag'&&chip.untagged))result.excludeUntagged=true;return result;},[chips,fileQuery,searchRevision,tags]);
 useEffect(()=>{const timer=setTimeout(()=>change.current(filters),160);return()=>clearTimeout(timer);},[filters]);
 useEffect(()=>{void window.lumina.command({type:'tags.searchPreferences'}).then(result=>setRecent(result.order==='name'?[]:result.recentIds??[])).catch(()=>{});},[tags]);
 useEffect(()=>{let valid=true;setFiles([]);if(!['file','excludeFile'].includes(mode??'')||!input.trim())return;const timer=setTimeout(()=>{void window.lumina.command({type:'media.nameSuggestions',query:input.trim()}).then(result=>{if(valid)setFiles(result);}).catch(()=>{});},100);return()=>{valid=false;clearTimeout(timer);};},[mode,input,searchRevision]);
 const options=useMemo<{value:string;label:string;untagged?:boolean;key?:string;pathIds?:string[]}[]>(()=>{if(!mode)return [];if(mode==='extension')return extensionSuggestions(input,formats).map(row=>({...row,untagged:false}));if(mode==='file'||mode==='excludeFile'){if(!input.trim())return [];const result=files.map(file=>({value:file.name,label:file.count>1?t("{0} · {1} 项", [file.name, file.count]):file.name,untagged:false}));if(!result.some(row=>row.value===input.trim()))result.push({value:input.trim(),label:t("搜索{0}“{1}”的文件", [mode==='excludeFile'?t("不包含"):t("包含"), input.trim()]),untagged:false});return result;}
  const matching:{value:string;label:string;untagged:boolean;key?:string;pathIds?:string[]}[]=tagSearchSuggestions(tagPaths,input,{order:recent.length?'recent':'name',recentIds:recent}).map(tag=>({value:tag.name,key:tag.key,pathIds:tag.pathIds,label:`${tag.directory?'▱ ':'#'}${input.trim()?tag.path??tagLabel(tag):tagLabel(tag)}`,untagged:false}));if(input.trim()&&!matching.length)matching.push({value:input.trim(),label:t("#{0}（按名称搜索）", [input.trim()]),untagged:false});return matching;
 },[files,tagPaths,input,mode,recent,formats,searchRevision]);
 function focus(){requestAnimationFrame(()=>field.current?.focus());}
 function choose(type:Mode){types.reset();setMode(type);setInput('');setOpen(true);setIndex(0);focus();}
 function commit(value:string,untagged=false,override?:Mode,pathIds?:string[]){const type=override??mode;if(!value.trim()||!type)return;if(type==='extension'){const ext=normalizeExtension(value);if(!/^[a-z0-9]{1,20}$/u.test(ext))return;value=`.${ext}`;}types.reset();setChips(current=>current.length>=20?current:[...current,{id:crypto.randomUUID(),type,value:value.trim(),untagged,pathIds,tagId:!untagged&&['tag','excludeTag'].includes(type)?tags.find(tag=>tag.name===value.trim())?.id:undefined}]);setInput('');setMode(null);setOpen(true);setIndex(0);focus();}
 return <div className="search-builder collection-search" ref={root}><span className="search-icon">⌕</span>{chips.map(chip=><SearchChip key={chip.id} label={chip.untagged?t("标签：{0}", [chip.type==='tag'?t("无"):t("有")]):`${t(modes.find(mode=>mode.type===chip.type)!.label)}：${chipValue(chip)}`} value={chipValue(chip)} exact={chip.exact} onToggleScope={chip.pathIds&&parentTags.has(chip.pathIds.at(-1)!)?()=>setChips(rows=>rows.map(row=>row.id===chip.id?{...row,exact:!row.exact}:row)):undefined} onRemove={()=>setChips(current=>current.filter(row=>row.id!==chip.id))}/>)}<span className="search-input-wrap">{mode&&<span className="search-prefix">{t(modes.find(row=>row.type===mode)!.label)}：</span>}<input aria-label={t("搜索当前媒体")} ref={field} value={input} title={input||undefined} maxLength={mode?undefined:200} placeholder={mode?t("输入后按回车"):t("搜索文件名…")} onFocus={()=>{if(!mode){setOpen(!fileQuery);setIndex(0);types.reset();}}} onClick={()=>{setOpen(!fileQuery);if(!mode){setIndex(0);types.reset();}}} onChange={event=>{
  const value=event.target.value;
  setInput(value);setOpen(Boolean(mode)||!value.trim());setIndex(0);
  if(!mode&&open&&value.trim())types.reset();
 }} onKeyDown={event=>{
  if(event.nativeEvent.isComposing||event.keyCode===229)return;
  if(fileQuery){if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();setOpen(false);}return;}
  if(open&&['tag','excludeTag'].includes(mode??'')&&tagSearchMenu.current?.key(event))return;
  if(!mode&&open&&types.key(event.key)){event.preventDefault();return;}
  if(event.key==='Escape'){event.preventDefault();setOpen(false);return;}
  if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();setOpen(true);const count=options.length;setIndex(current=>count?(current+(event.key==='ArrowDown'?1:-1)+count)%count:0);return;}
  if(event.key==='Backspace'&&!input){event.preventDefault();types.reset();if(mode)setMode(null);else setChips(current=>current.slice(0,-1));setOpen(true);setIndex(0);return;}
  if(event.key==='Enter'){event.preventDefault();if(!mode){setOpen(true);types.key('Enter');}else if(open&&options.length){const option=options[Math.min(index,options.length-1)]!;commit(option.value,option.untagged,undefined,option.pathIds);}else commit(input);}
 }}/>{open&&!mode&&!fileQuery&&<SearchTypeMenu state={types}/>}{open&&mode&&options.length>0&&(['tag','excludeTag'].includes(mode)?<TagSearchSuggestions ref={tagSearchMenu} onDismiss={()=>setOpen(false)} submenuRef={tagSearchSubmenu} tags={tags} query={input} options={options.map(option=>({...option,name:option.value}))} active={index} onActive={setIndex} onCommit={(name,untagged,pathIds)=>commit(name,untagged,undefined,pathIds)}/>:<div className="search-tag-suggestions" role="listbox" aria-label={mode==='file'||mode==='excludeFile'?t("文件名建议"):mode==='extension'?t("文件格式建议"):t("标签建议")}>{options.map((option,at)=><ActionButton role="option" aria-selected={at===index} className={at===index?'active':''} key={option.untagged?'__none':option.key??option.value} onClick={()=>commit(option.value,option.untagged,undefined,option.pathIds)}>{option.label}</ActionButton>)}</div>)}</span></div>;
}
