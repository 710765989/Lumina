import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {t} from './i18n';
const storageKey='lumina.general.collapsed.v1';
function saved(id:string){try{return JSON.parse(localStorage.getItem(storageKey)??'{}')[id]===true;}catch{return false;}}
function remember(id:string,expanded:boolean){try{let value:Record<string,boolean>;try{value=JSON.parse(localStorage.getItem(storageKey)??'{}');if(!value||Array.isArray(value)||typeof value!=='object')value={};}catch{value={};}value[id]=!expanded;localStorage.setItem(storageKey,JSON.stringify(value));}catch{}}
export function CollapsibleSetting({id,title,suffix,children,reveal=false,onRevealed}:{id:string;title:string;suffix?:string;children:ReactNode;reveal?:boolean;onRevealed?:()=>void}){
 const [open,setOpen]=useState(()=>reveal||!saved(id)),root=useRef<HTMLDetailsElement>(null);
 useLayoutEffect(()=>{if(!reveal||!root.current)return;const node=root.current;node.open=true;setOpen(true);remember(id,true);node.scrollIntoView({block:'start',behavior:'instant'});node.querySelector('summary')?.focus({preventScroll:true});onRevealed?.();},[reveal]);
 const heading=suffix?t(title)+' · '+suffix:t(title);
 return <details ref={root} className="general-setting" data-setting={id} open={open} onToggle={event=>{
  const expanded=event.currentTarget.open;if(expanded===open)return;setOpen(expanded);
  remember(id,expanded);
 }}><summary aria-label={t(open?'收起 {0}':'展开 {0}',[heading])}><strong>{heading}</strong><span>{t(open?'收起':'展开')}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></span></summary><div className="general-setting-body">{children}</div></details>;
}
