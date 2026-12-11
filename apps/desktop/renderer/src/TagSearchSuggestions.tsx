import {ProgressiveTagList} from './ProgressiveTagList';
import {forwardRef,useEffect,useImperativeHandle,useMemo,useRef,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {tagLabel,tagParents} from '@lumina/contracts';
import {ActionButton} from './ActionControls';
import {t} from './i18n';
import type {Tag} from './media-types';
import {tagSearchChildren} from './tag-suggestions';

export type TagSearchOption={name:string;label:string;key?:string;pathIds?:string[];untagged?:boolean};
export type TagSearchMenuHandle={key:(event:React.KeyboardEvent<HTMLInputElement>)=>boolean};
export const TagSearchSuggestions=forwardRef<TagSearchMenuHandle,{options:TagSearchOption[];tags:Tag[];active:number;onActive:(index:number)=>void;onCommit:(name:string,untagged?:boolean,pathIds?:string[])=>void;submenuRef:RefObject<HTMLDivElement>;query:string;onDismiss:()=>void}>(function TagSearchSuggestions({options,tags,active,onActive,onCommit,submenuRef,query,onDismiss},ref){
 const returningFocus=useRef(false);
 const popup=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>>();
 const [flyouts,setFlyouts]=useState<{option:TagSearchOption;left:number;top:number}[]>([]);
 const byParent=useMemo(()=>{const children=new Map<string,Tag[]>();for(const tag of tags)if(!tag.catalogHidden)for(const id of tagParents(tag)){const rows=children.get(id)??[];rows.push(tag);children.set(id,rows);}return children;},[tags]);
 const children=(option:TagSearchOption)=>tagSearchChildren(byParent.get(option.pathIds?.at(-1)??'')??[],option.pathIds??[]).map(tag=>({name:tag.name,label:`${tag.directory?'▱ ':'#'}${tagLabel(tag)}`,key:tag.pathIds!.join('/'),pathIds:tag.pathIds}));
 useEffect(()=>{popup.current?.querySelector<HTMLElement>(`[data-tag-search-option="${active}"]`)?.scrollIntoView({block:"nearest"});},[active]);
 function clear(){clearTimeout(timer.current);setFlyouts([]);}
 useEffect(()=>{clear();},[query,options.map(option=>option.key??option.name).join('|')]);
 useEffect(()=>{const close=(event:Event)=>{if(event.target instanceof Node&&submenuRef.current?.contains(event.target))return;clear();};window.addEventListener('resize',close);window.addEventListener('scroll',close,true);return()=>{clearTimeout(timer.current);window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);};},[]);
 function show(option:TagSearchOption,node:HTMLElement,level=0){
  clearTimeout(timer.current);if(!children(option).length){setFlyouts(rows=>rows.slice(0,level));return;}
  const rect=node.getBoundingClientRect(),width=Math.min(260,innerWidth-16);
  setFlyouts(rows=>[...rows.slice(0,level),{option,left:rect.right+width+8<=innerWidth?rect.right+4:Math.max(8,rect.left-width-4),top:Math.max(8,Math.min(rect.top,innerHeight-268))}]);
 }
 function leave(event:React.MouseEvent){const node=event.relatedTarget;if(node instanceof Node&&(popup.current?.contains(node)||submenuRef.current?.contains(node)))return;timer.current=setTimeout(()=>setFlyouts([]),180);}
 function commit(option:TagSearchOption){clear();onCommit(option.name,option.untagged,option.pathIds);}
 function focusLevel(level:number){requestAnimationFrame(()=>submenuRef.current?.querySelector<HTMLElement>(`[data-tag-search-level="${level}"] button`)?.focus());}
 useImperativeHandle(ref,()=>({key(event){if(event.key==='ArrowRight'){const option=options[active],node=popup.current?.querySelector<HTMLElement>(`[data-tag-search-option="${active}"]`);if(option&&node&&children(option).length){event.preventDefault();show(option,node);focusLevel(0);return true;}}if(['ArrowUp','ArrowDown','Escape'].includes(event.key))clear();return false;}}));
 return <><ProgressiveTagList items={options} resetKey={query} activeIndex={active} ref={popup} className="search-tag-suggestions tag-search-tree" role="listbox" aria-label={t('标签建议')} onClick={event=>event.stopPropagation()} onMouseEnter={()=>clearTimeout(timer.current)} onMouseLeave={leave} renderItem={(option,index)=><ActionButton key={option.key??option.name} data-tag-search-option={index} role="option" aria-selected={index===active} className={index===active?'active':''} title={option.label} onMouseEnter={event=>{onActive(index);show(option,event.currentTarget);}} onFocus={event=>{onActive(index);if(returningFocus.current){returningFocus.current=false;return;}show(option,event.currentTarget);}} onMouseDown={event=>event.preventDefault()} onKeyDown={event=>{
 if(event.key==='ArrowRight'&&children(option).length){event.preventDefault();show(option,event.currentTarget);focusLevel(0);}
 if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const next=(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;popup.current?.querySelector<HTMLElement>(`[data-tag-search-option="${next}"]`)?.focus();}
 if(event.key==='Escape'){event.preventDefault();clear();onDismiss();}
 }} onClick={()=>commit(option)}><span>{option.label}</span>{children(option).length>0&&<span className="tag-submenu-arrow" aria-hidden="true">›</span>}</ActionButton>}/>{flyouts.length>0&&createPortal(<div ref={submenuRef} onClick={event=>event.stopPropagation()}>{flyouts.map((flyout,level)=><div key={flyout.option.key??flyout.option.name} data-tag-search-level={level} className="tag-submenu tag-search-submenu" role="menu" aria-label={t('{0}的子标签',[flyout.option.name])} style={{left:flyout.left,top:flyout.top}} onMouseEnter={()=>clearTimeout(timer.current)} onMouseLeave={leave} onKeyDown={event=>{
  if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const rows=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button')),at=rows.indexOf(document.activeElement as HTMLButtonElement);rows[(at+(event.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus();}
  if(event.key==='ArrowLeft'||event.key==='Escape'){event.preventDefault();setFlyouts(rows=>rows.slice(0,level));returningFocus.current=true;if(level)focusLevel(level-1);else popup.current?.querySelector<HTMLElement>(`[data-tag-search-option="${active}"]`)?.focus();}
 }}><strong title={flyout.option.label}>{flyout.option.name}</strong><ProgressiveTagList items={children(flyout.option)} resetKey={flyout.option.key??flyout.option.name} onScroll={()=>setFlyouts(rows=>rows.slice(0,level+1))} renderItem={option=><ActionButton key={option.key} role="menuitem" title={option.pathIds?.map(id=>tags.find(tag=>tag.id===id)?.name??'').join(' > ')} onMouseEnter={event=>show(option,event.currentTarget,level+1)} onFocus={event=>{if(returningFocus.current){returningFocus.current=false;return;}show(option,event.currentTarget,level+1);}} onKeyDown={event=>{if(event.key==='ArrowRight'&&children(option).length){event.preventDefault();event.stopPropagation();show(option,event.currentTarget,level+1);focusLevel(level+1);}}} onClick={()=>commit(option)}>{option.label}{children(option).length>0&&<span className="tag-submenu-arrow"> ›</span>}</ActionButton>}/></div>)}</div>,document.body)}</>;
});
