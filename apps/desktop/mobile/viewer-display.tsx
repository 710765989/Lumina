import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {translator,type Language} from './i18n';
type FullElement=HTMLDivElement&{webkitRequestFullscreen?:()=>void|Promise<void>};
type FullDocument=Document&{webkitFullscreenElement?:Element;webkitExitFullscreen?:()=>void|Promise<void>};
export function useViewerDisplay(){
 const root=useRef<FullElement>(null),bottom=useRef<HTMLDivElement>(null),[rotated,setRotated]=useState(false),[nativeFull,setNativeFull]=useState(false),[pageFull,setPageFull]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const active=useRef(true),lock=useRef(false),fullRef=useRef(false),nativeElement=()=>document.fullscreenElement||(document as FullDocument).webkitFullscreenElement;
 const full=nativeFull||pageFull;fullRef.current=full;
 async function leave(){
  setPageFull(false);
  if(nativeElement()===root.current){const doc=document as FullDocument;try{if(doc.exitFullscreen)await doc.exitFullscreen();else await doc.webkitExitFullscreen?.();}catch{}}
 }
 async function toggle(){
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{
   if(fullRef.current){await leave();return;}
   const node=root.current;if(!node)return;
   try{if(node.requestFullscreen)await node.requestFullscreen();else if(node.webkitRequestFullscreen)await node.webkitRequestFullscreen();else throw Error('Unavailable');}
   catch{if(active.current){setPageFull(true);setNotice('当前浏览器不支持系统全屏，已切换为页面全屏。');}}
   if(active.current)setNativeFull(nativeElement()===node);
  }finally{lock.current=false;if(active.current)setBusy(false);}
 }
 useEffect(()=>{
  active.current=true;const node=root.current,changed=()=>setNativeFull(nativeElement()===node);
  document.addEventListener('fullscreenchange',changed);document.addEventListener('webkitfullscreenchange',changed);
  return()=>{active.current=false;document.removeEventListener('fullscreenchange',changed);document.removeEventListener('webkitfullscreenchange',changed);if(nativeElement()===node){const doc=document as FullDocument;try{void (doc.exitFullscreen?.()??doc.webkitExitFullscreen?.())?.catch(()=>{});}catch{}}};
 },[]);
 useLayoutEffect(()=>{const node=bottom.current;if(!node)return;const resize=()=>root.current?.style.setProperty('--viewer-bottom-height',Math.ceil(node.clientHeight)+'px'),observer=new ResizeObserver(resize);observer.observe(node);resize();return()=>observer.disconnect();},[]);
 return {root,bottom,rotated,rotate:()=>setRotated(value=>!value),full,fullRef,busy,toggle,leave,notice};
}
export function ViewerDisplayButtons({display,language}:{display:ReturnType<typeof useViewerDisplay>;language:Language}){
 const t=translator(language);
 return <><button type="button" aria-label={t('旋转屏幕')} title={t(display.rotated?'恢复屏幕方向':'旋转屏幕')} aria-pressed={display.rotated} onClick={display.rotate}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M19 8a8 8 0 0 0-14-1M5 3v4h4"/><rect x="8" y="8" width="9" height="13" rx="2" transform="rotate(-25 12 14)"/></svg></button><button type="button" aria-label={t(display.full?'退出全屏':'全屏显示')} title={t(display.full?'退出全屏':'全屏显示')} aria-pressed={display.full} disabled={display.busy} onClick={()=>void display.toggle()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">{display.full?<path d="M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6"/>:<path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/>}</svg></button></>;
}
