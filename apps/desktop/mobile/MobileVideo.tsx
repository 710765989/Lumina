import {tryBrowserMp4,type BrowserSource} from './browser-video';
import React,{useEffect,useRef,useState,type RefObject} from 'react';
import {translator,type Language} from './i18n';
// Tab-local hints expire quickly and contain no URL or access grant.
const recent=new Map<string,{mode:'compatible'|'browser';until:number}>();
type State={state:'preparing'|'ready'|'paused'|'failed';processed:number;total:number};
type Mode='original'|'remuxing'|'browser'|'preparing'|'compatible'|'paused'|'failed';
function viewerSession(){const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]!&15)|64;bytes[8]=(bytes[8]!&63)|128;const hex=[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;}

async function request(url:string,signal:AbortSignal,body?:unknown):Promise<State>{
 const abort=new AbortController(),cancel=()=>abort.abort();if(signal.aborted)abort.abort();else signal.addEventListener('abort',cancel,{once:true});const timer=setTimeout(()=>abort.abort(),8000);
 try{const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:abort.signal,...body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}});if(response.status===401)dispatchEvent(new Event('lumina-mobile-session-expired'));if(!response.ok)throw Object.assign(Error('Playback unavailable'),{status:response.status});return await response.json();}
 finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
function delay(signal:AbortSignal,ms:number){return new Promise<void>((resolve,reject)=>{const cancel=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));},timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});});}
export function MobileVideo({id,name,language,controls,videoRef,hdr=false,source={}}:{source?:BrowserSource;hdr?:boolean;id:string;name:string;language:Language;controls:boolean;videoRef:RefObject<HTMLVideoElement>}){
 const key=JSON.stringify([id,source.sourceKey,source.modifiedAtMs,source.sizeBytes]);
 const [previous]=useState(()=>{const hint=recent.get(key);return hint&&hint.until>Date.now()&&!hdr?hint.mode:undefined;});
 const t=translator(language),[mode,setMode]=useState<Mode>(previous==='browser'?'remuxing':previous?'preparing':'original'),[ready,setReady]=useState(false),[progress,setProgress]=useState(0),[nonce,setNonce]=useState(0),[paused,setPaused]=useState(true);
 const session=useRef('');if(!session.current)session.current=viewerSession();const modeRef=useRef<Mode>(mode),work=useRef<AbortController>(),leased=useRef(false),mounted=useRef(true),pictureTimer=useRef<ReturnType<typeof setTimeout>>(),resume=useRef({time:0,play:false});
 const playable=(value:Mode)=>value==='original'||value==='browser'||value==='compatible';
 const base=`/api/media/${encodeURIComponent(id)}`,pause=()=>{if(!leased.current)return;leased.current=false;void fetch(base+'/playback',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'pause',session:session.current})}).catch(()=>{});};
 function change(next:Mode){modeRef.current=next;if(mounted.current)setMode(next);}
 function clearPictureCheck(){clearTimeout(pictureTimer.current);pictureTimer.current=undefined;}
 function stop(){clearPictureCheck();const pending=work.current;work.current=undefined;pending?.abort();pause();}
 function current(node:HTMLVideoElement){return mounted.current&&videoRef.current===node;}
 function play(node:HTMLVideoElement){void node.play().catch((error:Error)=>{if(!current(node))return;setPaused(true);if(error.name==='NotSupportedError'||node.error?.code===3||node.error?.code===4)unsupported(node);});}
 // Cleanup uses the node captured by the mode effect below. The shared ref
 // may already point to the next video's element during passive unmount.
 useEffect(()=>{mounted.current=true;if(previous)void compatibility(previous==='browser');return()=>{mounted.current=false;stop();};},[id]);
 useEffect(()=>{const node=videoRef.current;if(node&&playable(mode)){setPaused(node.paused);play(node);}return()=>{clearPictureCheck();if(node){node.pause();node.removeAttribute('src');node.load();}};},[mode,nonce]);
 function unsupported(node:HTMLVideoElement){
  if(!current(node)||!playable(modeRef.current)||work.current)return;
  if(modeRef.current==='compatible'){stop();node.pause();setReady(false);change('failed');recent.delete(key);return;}
  const remux=modeRef.current==='original'&&tryBrowserMp4(source,type=>node.canPlayType(type));
  void compatibility(remux);
 }
 async function compatibility(remux=false){
  if(work.current||!mounted.current)return;
  clearPictureCheck();
  const node=videoRef.current;
  if(node&&playable(modeRef.current)){
   const time=Number.isFinite(node.currentTime)?node.currentTime:0;
   resume.current={time:time||resume.current.time,play:!node.paused};
  }
  pause();
  const abort=new AbortController();work.current=abort;
  setReady(false);setProgress(0);
  try{
   while(!abort.signal.aborted&&mounted.current){
    change(remux?'remuxing':'preparing');
    const viewer=viewerSession();session.current=viewer;leased.current=true;
    let state=await request(base+'/playback',abort.signal,{action:remux?'remux':'prepare',session:viewer});
    let poll=0;
    while(state.state==='preparing'&&!abort.signal.aborted&&mounted.current){
     setProgress(state.total?Math.min(99,Math.round(state.processed/state.total*100)):0);
     if(poll>0)await delay(abort.signal,remux?Math.min(500,poll*100):Math.min(700,poll*200));
     poll++;state=await request(base+'/playback-status?session='+viewer,abort.signal);
    }
    if(abort.signal.aborted||!mounted.current)return;
    if(state.state==='ready'){change(remux?'browser':'compatible');return;}
    pause();
    if(remux&&state.state==='failed'){remux=false;continue;}
    recent.delete(key);change(state.state==='paused'?'paused':'failed');return;
   }
  }catch(error){
   if(!abort.signal.aborted&&mounted.current){recent.delete(key);pause();change((error as {status?:number}).status===404?'paused':'failed');}
  }finally{if(work.current===abort)work.current=undefined;}
 }
 function decoded(event:React.SyntheticEvent<HTMLVideoElement>){
  const node=event.currentTarget;if(!current(node)||!playable(modeRef.current))return;
  // Some Android decoders accept the AAC track but silently discard video.
  // canplay/loadeddata alone therefore do not prove that a picture exists.
  if(node.videoWidth&&node.videoHeight){
   clearPictureCheck();setReady(true);
   const route=modeRef.current;
   if(!ready&&(route==='compatible'||route==='browser')){
    recent.set(key,{mode:route,until:Date.now()+600000});
    if(recent.size>64)recent.delete(recent.keys().next().value!);
   }
   return;
  }
  // Safari may report dimensions after loadeddata/canplay. Wait for actual
  // playback progress and a grace period before treating it as audio-only.
  if(node.readyState>=2&&node.currentTime>.05&&!pictureTimer.current){pictureTimer.current=setTimeout(()=>{pictureTimer.current=undefined;if(!current(node)||node.videoWidth&&node.videoHeight||node.currentTime<=.05)return;unsupported(node);},1200);}
 }
 function original(){recent.delete(key);stop();resume.current={time:0,play:false};change('original');setReady(false);setNonce(value=>value+1);}
 return <><video ref={videoRef} key={id+':'+mode+':'+nonce} aria-label={name} src={mode==='original'?base+'/video':(mode==='compatible'||mode==='browser')?base+'/playback?session='+session.current:undefined} poster={base+'/thumbnail'} controls={controls&&playable(mode)} playsInline preload="metadata" onPlay={()=>setPaused(false)} onPause={()=>setPaused(true)} onEnded={()=>setPaused(true)} onLoadedMetadata={event=>{if(modeRef.current!=='compatible'&&modeRef.current!=='browser')return;const node=event.currentTarget;if(resume.current.time>0&&resume.current.time<node.duration)node.currentTime=resume.current.time;}} onLoadedData={decoded} onCanPlay={decoded} onPlaying={decoded} onTimeUpdate={decoded} onError={event=>{
  if(!current(event.currentTarget)||!playable(modeRef.current))return;const code=event.currentTarget.error?.code;if(code===3||code===4){unsupported(event.currentTarget);return;}stop();recent.delete(key);setReady(false);change('failed');
 }}/>{paused&&controls&&playable(mode)&&<button className="mobile-video-play" aria-label={t('播放视频')} onClick={event=>{event.stopPropagation();if(videoRef.current)play(videoRef.current);}}>▶</button>}{!ready&&!paused&&playable(mode)&&<span className="spinner"/>}{mode==='remuxing'&&<div className="mobile-video-status" role="status"><span className="spinner"/><p>{t('正在尝试浏览器播放…')}</p><small>{t('保留原视频画面，只调整封装和必要的音频。')}</small></div>}{mode==='preparing'&&<div className="mobile-video-status" role="status"><span className="spinner"/><p>{t('正在准备兼容视频…')}{progress>0?` ${progress}%`:''}</p><small>{t('关闭后暂停，下次打开可继续；已生成的缓存会复用。')}</small></div>}{(mode==='failed'||mode==='paused')&&<div className="mobile-video-status" role="status"><p>{t(mode==='paused'?'视频准备已暂停，可继续准备。':'视频暂时无法播放，可尝试兼容播放。')}</p><button onClick={()=>void compatibility()}>{t(mode==='paused'?'继续准备':'重试兼容播放')}</button><small>{t('仍无法播放时，建议在电脑上使用其他播放器打开。')}</small></div>}{hdr&&(mode==='original'||mode==='browser')&&<button className="mobile-video-action" onClick={()=>void compatibility()}>{t('使用 SDR 预览')}</button>}{mode!=='original'&&mode!=='browser'&&<button className="mobile-video-action" onClick={original}>{t('使用原视频')}</button>}</>;
}
