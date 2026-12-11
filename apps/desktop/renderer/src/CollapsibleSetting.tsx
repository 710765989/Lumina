import {useState,type ReactNode} from 'react';
import {t} from './i18n';
const storageKey='lumina.general.collapsed.v1';
function saved(id:string){try{return JSON.parse(localStorage.getItem(storageKey)??'{}')[id]===true;}catch{return false;}}
export function CollapsibleSetting({id,title,children}:{id:string;title:string;children:ReactNode}){
 const [open,setOpen]=useState(()=>!saved(id));
 return <details className="general-setting" data-setting={id} open={open} onToggle={event=>{
  const expanded=event.currentTarget.open;if(expanded===open)return;setOpen(expanded);
  try{let value:Record<string,boolean>;try{value=JSON.parse(localStorage.getItem(storageKey)??'{}');if(!value||Array.isArray(value)||typeof value!=='object')value={};}catch{value={};}value[id]=!expanded;localStorage.setItem(storageKey,JSON.stringify(value));}catch{}
 }}><summary aria-label={t(open?'收起 {0}':'展开 {0}',[t(title)])}><strong>{t(title)}</strong><span>{t(open?'收起':'展开')}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></span></summary><div className="general-setting-body">{children}</div></details>;
}
