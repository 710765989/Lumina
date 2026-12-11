import {ProgressiveTagList} from './ProgressiveTagList';
import {createPortal} from 'react-dom';
import {useEffect,useMemo,useRef,useState} from 'react';
import {tagLabel} from '@lumina/contracts';
import {ActionButton} from './ActionControls';
import {useDismissableLayer} from './useDismissableLayer';
import type {TagSuggestion} from './tag-suggestions';
import {matchesSearch} from './localized-search';
import {t} from './i18n';

export function TagParentPicker({paths,selected,query,onQuery,onToggle,disabled,canAdd}:{paths:TagSuggestion[];selected:string[];query:string;onQuery:(query:string)=>void;onToggle:(id:string)=>void;disabled:boolean;canAdd:(id:string)=>boolean}){
 const root=useRef<HTMLDivElement>(null),popups=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>>();
 const [layers,setLayers]=useState<{parent:TagSuggestion;left:number;top:number}[]>([]);
 const close=()=>setLayers([]);useDismissableLayer(layers.length>0,close,[root,popups]);
 useEffect(()=>{close();},[query,disabled]);
 useEffect(()=>{const dismiss=(event:Event)=>{if(event.target instanceof Node&&popups.current?.contains(event.target))return;close();};window.addEventListener('resize',dismiss);window.addEventListener('scroll',dismiss,true);return()=>{clearTimeout(timer.current);window.removeEventListener('resize',dismiss);window.removeEventListener('scroll',dismiss,true);};},[]);
 const byParent=useMemo(()=>{const groups=new Map<string,TagSuggestion[]>();for(const row of paths)if(row.pathIds.length>1){const key=JSON.stringify(row.pathIds.slice(0,-1)),rows=groups.get(key)??[];rows.push(row);groups.set(key,rows);}return groups;},[paths]);
 const children=(parent:TagSuggestion)=>byParent.get(JSON.stringify(parent.pathIds))??[];
 function show(row:TagSuggestion,node:HTMLElement,level:number){clearTimeout(timer.current);const rows=children(row),rect=node.getBoundingClientRect(),width=Math.min(250,innerWidth-24);setLayers(current=>[...current.slice(0,level),...rows.length?[{parent:row,left:rect.right+width+8<=innerWidth?rect.right+4:Math.max(8,rect.left-width-4),top:Math.max(8,Math.min(rect.top,innerHeight-Math.min(280,rows.length*38+44)-8))}]:[]]);}
 function leave(event:React.MouseEvent){const target=event.relatedTarget;if(target instanceof Node&&(root.current?.contains(target)||popups.current?.contains(target)))return;timer.current=setTimeout(close,180);}
 function rowView(row:TagSuggestion,level:number,search=false){const nested=children(row).length>0,unavailable=disabled||!selected.includes(row.id)&&!canAdd(row.id);return <div className="tag-parent-row" key={row.key} data-parent-key={row.key} onMouseEnter={event=>show(row,event.currentTarget,level)} onFocus={event=>show(row,event.currentTarget,level)}>
  <label className="check-label" title={row.path}><input type="checkbox" aria-label={t('父标签 {0}',[row.name])} checked={selected.includes(row.id)} disabled={unavailable} onChange={()=>onToggle(row.id)}/><span>{search?row.path:tagLabel(row)}</span></label>
  {nested&&<ActionButton type="button" className="tag-parent-expand" aria-label={t('展开子标签 {0}',[row.name])} onClick={event=>{show(row,event.currentTarget.parentElement!,level);requestAnimationFrame(()=>popups.current?.querySelector<HTMLElement>(`[data-parent-level="${level}"] input:not(:disabled)`)?.focus());}}>›</ActionButton>}
 </div>;}
 const shown=query.trim()?paths.filter(row=>[row.name,row.englishName??'',row.path,...(row.aliases??[])].some(value=>matchesSearch(value,query))):paths.filter(row=>row.pathIds.length===1);
 return <><div ref={root} className="tag-parent-picker" onMouseEnter={()=>clearTimeout(timer.current)} onMouseLeave={leave}>
  <input className="tag-parent-search" type="search" aria-label={t('搜索父标签')} placeholder={t('搜索父标签或子标签…')} value={query} disabled={disabled} onChange={event=>onQuery(event.target.value)}/>
  <p className="dialog-hint">{t('先选择顶级标签，悬停展开子标签；也可直接搜索各级标签。')}</p>
  <ProgressiveTagList className="tag-parent-root-list" items={shown} resetKey={query} renderItem={row=>rowView(row,0,Boolean(query.trim()))}/>{!shown.length&&<p className="dialog-hint">{t('没有匹配的父标签')}</p>}
  {selected.length>0&&<div className="tag-parent-selected">{selected.map(id=>{const row=paths.find(row=>row.id===id);return row&&<span key={id} title={row.path}>{row.path}<ActionButton type="button" disabled={disabled} aria-label={t('取消父标签 {0}',[row.name])} onClick={()=>onToggle(id)}>×</ActionButton></span>;})}</div>}
 </div>{layers.length>0&&createPortal(<div ref={popups} className="tag-parent-flyouts" onMouseEnter={()=>clearTimeout(timer.current)} onMouseLeave={leave}>{layers.map((layer,level)=><div className="tag-parent-flyout" data-parent-level={level} key={layer.parent.key} role="group" aria-label={t('{0}的子标签',[tagLabel(layer.parent)])} style={{left:layer.left,top:layer.top}}><strong title={layer.parent.path}>{layer.parent.path}</strong><ProgressiveTagList items={children(layer.parent)} resetKey={layer.parent.key} onScroll={()=>setLayers(current=>current.slice(0,level+1))} renderItem={row=>rowView(row,level+1)}/></div>)}</div>,document.body)}</>;
}
