import type {MobileSortBy} from './mobile-sort';
import React from 'react';
import {LivePhoto,LivePhotoProvider} from './LivePhoto';
import {translator,type Language} from './i18n';
export type MobileMedia={id:string;name:string;kind:string;sizeBytes:number;modifiedAtMs:number;capturedAtMs:number|null;width:number|null;height:number|null};
export type View='grid'|'timeline'|'masonry'|'list';
export function Gallery({sortBy='fileTime',items,view,language,liveEnabled,onToggleLive,onOpen,renderPhoto,onPair}:{sortBy?:MobileSortBy;items:MobileMedia[];view:View;language:Language;liveEnabled:boolean;onToggleLive:()=>void;onOpen:(id:string)=>void;renderPhoto:(item:MobileMedia)=>React.ReactNode;onPair?:(photoId:string,videoId:string)=>void}){
 const t=translator(language),locale=language==='ja'?'ja-JP':language;
 function card(item:MobileMedia){return <article className="mobile-media" data-media-id={item.id} key={item.id} style={view==='masonry'?{'--photo-ratio':`${item.width||4} / ${item.height||3}`} as React.CSSProperties:undefined}><button className="media-card" aria-label={item.name} onClick={()=>onOpen(item.id)}>{renderPhoto(item)}{item.kind==='video'&&<span className="video-badge">▶</span>}</button>{item.kind==='photo'&&<LivePhoto id={item.id} enabled={liveEnabled} language={language} onToggle={onToggleLive}/>} {view==='list'&&<button className="list-media-details" onClick={()=>onOpen(item.id)} title={item.name}><strong>{item.name}</strong><small>{new Date(sortBy==='capturedAt'?(item.capturedAtMs??item.modifiedAtMs):item.modifiedAtMs).toLocaleDateString(locale)} · {(item.sizeBytes/1024**2).toFixed(1)} MB</small></button>}</article>;}
 const groups: {name:string;items:MobileMedia[]}[]=[];
 for(const item of items){const name=new Date(sortBy==='capturedAt'?(item.capturedAtMs??item.modifiedAtMs):item.modifiedAtMs).toLocaleDateString(locale,{year:'numeric',month:'long',day:'numeric'});const previous=groups.at(-1);if(previous?.name===name)previous.items.push(item);else groups.push({name,items:[item]});}
 return <LivePhotoProvider onPair={onPair}><div className={`mobile-gallery view-${view}`} aria-label={t('媒体列表')} data-view={view}>{view==='timeline'&&['fileTime','capturedAt'].includes(sortBy)?groups.map(group=><section key={group.name+':'+group.items[0]!.id}><h2 className="month-heading">{group.name}</h2><div className="media-grid">{group.items.map(card)}</div></section>):<div className="media-grid">{items.map(card)}</div>}</div></LivePhotoProvider>;
}
