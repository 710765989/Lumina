import React,{createContext,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {translator,type Language} from './i18n';

type Entry={ratio:number;area:number;set:(playing:boolean)=>void};
type LiveInfo={live:boolean;companionId?:string;canExportPair?:boolean};
export type MotionKind='paired'|'embedded';
class LiveSlots{
 entries=new Map<HTMLElement,Entry>();
 onPair?:(photoId:string,videoId:string)=>void;
 private info=new Map<string,Promise<LiveInfo>>();private active=0;private waiting:(()=>void)[]=[];private closed=false;private requests=new Set<AbortController>();
 read(id:string){
  const cached=this.info.get(id);if(cached)return cached;
  const work=(async()=>{
   if(this.active>=3)await new Promise<void>(resolve=>this.waiting.push(resolve));
   if(this.closed)throw Error('Gallery closed');this.active++;
   const abort=new AbortController();this.requests.add(abort);const timeout=setTimeout(()=>abort.abort(),10000);
   try{const response=await fetch(`/api/media/${id}/live-info`,{credentials:'same-origin',cache:'no-store',signal:abort.signal});if(!response.ok)throw Error('Live Photo unavailable');return await response.json() as LiveInfo;}
   finally{clearTimeout(timeout);this.requests.delete(abort);this.active--;this.waiting.shift()?.();}
  })();this.info.set(id,work);void work.catch(()=>{if(this.info.get(id)===work)this.info.delete(id);});
  if(this.info.size>256)this.info.delete(this.info.keys().next().value!);return work;
 }
 close(){this.closed=true;for(const request of this.requests)request.abort();for(const resume of this.waiting)resume();this.waiting=[];this.entries.clear();this.info.clear();}
 update(){const visible=[...this.entries.values()].filter(row=>row.ratio>=.6).sort((a,b)=>b.ratio-a.ratio||b.area-a.area),active=new Set(document.hidden?[]:visible.slice(0,4));for(const row of this.entries.values())row.set(active.has(row));}
}
const Slots=createContext<LiveSlots|null>(null);
export function LivePhotoProvider({children,onPair}:{children:React.ReactNode;onPair?:(photoId:string,videoId:string)=>void}){
 const slots=useMemo(()=>new LiveSlots(),[]);
 slots.onPair=onPair;
 useEffect(()=>{const update=()=>slots.update();document.addEventListener('visibilitychange',update);return()=>{document.removeEventListener('visibilitychange',update);slots.close();};},[slots]);
 return <Slots.Provider value={slots}>{children}</Slots.Provider>;
}
export function LiveBadge({enabled,language,onToggle}:{enabled:boolean;language:Language;onToggle:()=>void}){
 const t=translator(language);
 return <button type="button" className="live-badge" aria-label={t(enabled?'关闭实况':'开启实况')} title={t(enabled?'关闭实况':'开启实况')} onClick={event=>{event.stopPropagation();onToggle();}}><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>{enabled&&<circle cx="8" cy="8" r="3.5" fill="currentColor"/>}</svg>{t('实况')}</button>;
}
export function LivePhoto({id,enabled,viewer=false,language,onToggle,onMotion}:{id:string;enabled:boolean;viewer?:boolean;onMotion?:(kind:MotionKind|undefined)=>void;language:Language;onToggle:()=>void}){
 const [live,setLive]=useState(false),[visible,setVisible]=useState(viewer),[playing,setPlaying]=useState(viewer&&!document.hidden),[ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 const root=useRef<HTMLDivElement>(null),video=useRef<HTMLVideoElement>(null),slots=useContext(Slots),t=translator(language);
 useEffect(()=>{
  const node=root.current;if(!node)return;
  const observer=new IntersectionObserver(entries=>{const value=entries[0]!;setVisible(value.isIntersecting);if(slots){slots.entries.set(node,{ratio:live&&enabled?value.intersectionRatio:0,area:value.intersectionRect.width*value.intersectionRect.height,set:setPlaying});slots.update();}else setPlaying(!document.hidden&&value.isIntersecting);},{threshold:[0,.25,.6,.9,1]});
  observer.observe(node);const changed=()=>{if(viewer)setPlaying(!document.hidden);};document.addEventListener('visibilitychange',changed);
  return()=>{observer.disconnect();document.removeEventListener('visibilitychange',changed);slots?.entries.delete(node);slots?.update();};
 },[id,live,enabled,slots,viewer]);
 useEffect(()=>{
  if(!visible)return;
  if(slots){let valid=true;void slots.read(id).then(value=>{if(valid){setLive(value.live);if(value.live&&value.companionId)slots.onPair?.(id,value.companionId);}}).catch(()=>{});return()=>{valid=false;};}
  const abort=new AbortController();const timeout=setTimeout(()=>abort.abort(),10000);
  void fetch(`/api/media/${id}/live-info`,{credentials:'same-origin',cache:'no-store',signal:abort.signal}).then(async response=>{if(!response.ok)throw Error();return response.json();}).then((value:LiveInfo)=>{
   if(abort.signal.aborted)return;
   setLive(value.live===true);
   onMotion?.(!value.live||value.canExportPair===false?undefined:value.companionId?'paired':'embedded');
  }).catch(()=>{}).finally(()=>clearTimeout(timeout));
  return()=>{clearTimeout(timeout);abort.abort();};
 },[id,visible,slots]);
 useEffect(()=>{setFailed(false);setReady(false);},[id,enabled]);
 const active=live&&enabled&&playing&&!failed;
 useEffect(()=>{setReady(false);const node=video.current;return()=>{if(node){node.pause();node.removeAttribute('src');node.load();}};},[id,active]);
 return <div ref={root} className={`mobile-live${viewer?' viewer-live':''}`}>
  {live&&<LiveBadge enabled={enabled} language={language} onToggle={onToggle}/>}
  {active&&<video key={id} ref={video} className={ready?'ready':''} src={`/api/media/${id}/live`} muted autoPlay loop playsInline preload="metadata" onLoadedData={event=>{setReady(true);void event.currentTarget.play().catch(()=>{});}} onError={()=>{setFailed(true);setReady(false);}}/>}
  {viewer&&failed&&<p className="live-fallback">{t('实况片段暂不能播放，已显示静态照片。')}</p>}
 </div>;
}
