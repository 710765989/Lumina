import React,{useLayoutEffect,useRef,useState} from 'react';
import {translator,type Language} from './i18n';
type Item={id:string;name:string;kind:string};
const step=62;
export function Filmstrip({items,current,language,onChange,renderPhoto}:{items:Item[];current:string;language:Language;onChange:(id:string)=>void;renderPhoto:(item:Item)=>React.ReactNode}){
 const root=useRef<HTMLDivElement>(null),[window,setWindow]=useState({left:0,width:390}),t=translator(language),index=items.findIndex(item=>item.id===current);
 useLayoutEffect(()=>{const node=root.current;if(!node)return;const observer=new ResizeObserver(()=>setWindow({left:node.scrollLeft,width:node.clientWidth}));observer.observe(node);return()=>observer.disconnect();},[]);
 useLayoutEffect(()=>{const node=root.current;if(!node||index<0)return;node.scrollLeft=Math.max(0,index*step+step/2-node.clientWidth/2);setWindow({left:node.scrollLeft,width:node.clientWidth});},[current,index,window.width]);
 const start=Math.max(0,Math.floor(window.left/step)-2),end=Math.min(items.length,Math.ceil((window.left+window.width)/step)+2);
 return <div ref={root} className="mobile-filmstrip" role="region" aria-label={t('胶片预览')} onScroll={event=>setWindow({left:event.currentTarget.scrollLeft,width:event.currentTarget.clientWidth})}><div className="filmstrip-track" style={{width:items.length*step}}>{items.slice(start,end).map((item,offset)=><button type="button" key={item.id} className="filmstrip-item" data-media-id={item.id} style={{left:(start+offset)*step}} aria-label={item.name} aria-current={item.id===current?'true':undefined} onClick={()=>onChange(item.id)}>{renderPhoto(item)}{item.kind==='video'&&<span className="filmstrip-video">▶</span>}</button>)}</div></div>;
}
