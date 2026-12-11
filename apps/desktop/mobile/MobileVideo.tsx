import React,{useEffect,useRef,useState,type RefObject} from 'react';
import {translator,type Language} from './i18n';
type State={state:'preparing'|'ready'|'paused'|'failed';processed:number;total:number};
type Mode='original'|'preparing'|'compatible'|'paused'|'failed';
function viewerSession(){const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]!&15)|64;bytes[8]=(bytes[8]!&63)|128;const hex=[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;}

async function request(url:string,signal:AbortSignal,body?:unknown):Promise<State>{
 const abort=new AbortController(),cancel=()=>abort.abort();if(signal.aborted)abort.abort();else signal.addEventListener('abort',cancel,{once:true});const timer=setTimeout(()=>abort.abort(),8000);
 try{const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:abort.signal,...body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}});if(response.status===401)dispatchEvent(new Event('lumina-mobile-session-expired'));if(!response.ok)throw Object.assign(Error('Playback unavailable'),{status:response.status});return await response.json();}
 finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
function delay(signal:AbortSignal){return new Promise<void>((resolve,reject)=>{const cancel=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));},timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},700);if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});});}
export function MobileVideo({id,name,language,controls,videoRef}:{id:string;name:string;language:Language;controls:boolean;videoRef:RefObject<HTMLVideoElement>}){
 const t=translator(language),[mode,setMode]=useState<Mode>('original'),[ready,setReady]=useState(false),[progress,setProgress]=useState(0),[nonce,setNonce]=useState(0);
 const session=useRef('');if(!session.current)session.current=viewerSession();const modeRef=useRef<Mode>('original'),work=useRef<AbortController>(),leased=useRef(false),mounted=useRef(true),resume=useRef({time:0,play:false});
 const base=`/api/media/${encodeURIComponent(id)}`,pause=()=>{if(!leased.current)return;leased.current=false;void fetch(base+'/playback',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'pause',session:session.current})}).catch(()=>{});};
 function change(next:Mode){modeRef.current=next;if(mounted.current)setMode(next);}
 function stop(){const pending=work.current;work.current=undefined;pending?.abort();pause();}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop();const node=videoRef.current;if(node){node.pause();node.removeAttribute('src');node.load();}};},[id]);
 useEffect(()=>{const node=videoRef.current;return()=>{if(node){node.pause();node.removeAttribute('src');node.load();}};},[mode,nonce]);
 async function compatibility(){
  if(work.current)return;const node=videoRef.current;if(modeRef.current==='original'&&node)resume.current={time:node.currentTime||0,play:!node.paused};
  const abort=new AbortController();session.current=viewerSession();const viewer=session.current;work.current=abort;change('preparing');setReady(false);setProgress(0);if(node){node.pause();node.removeAttribute('src');node.load();}
  leased.current=true;try{let state=await request(base+'/playback',abort.signal,{action:'prepare',session:viewer});if(state.state==='preparing')state=await request(base+'/playback-status?session='+viewer,abort.signal);
   while(!abort.signal.aborted&&mounted.current){
    if(state.state==='ready'){change('compatible');return;}
    if(state.state==='failed'||state.state==='paused'){change(state.state);return;}
    setProgress(state.total?Math.min(99,Math.round(state.processed/state.total*100)):0);await delay(abort.signal);state=await request(base+'/playback-status?session='+viewer,abort.signal);
   }
  }catch(error){if(!abort.signal.aborted&&mounted.current){pause();change((error as {status?:number}).status===404?'paused':'failed');}}
  finally{if(work.current===abort)work.current=undefined;}
 }
 function decoded(event:React.SyntheticEvent<HTMLVideoElement>){
  if(!['original','compatible'].includes(modeRef.current))return;const node=event.currentTarget;
  // Some Android decoders accept the AAC track but silently discard video.
  // canplay/loadeddata alone therefore do not prove that a picture exists.
  if(node.readyState>=2&&(!node.videoWidth||!node.videoHeight)){if(modeRef.current==='original')void compatibility();else{node.pause();setReady(false);change('failed');}return;}
  if(node.videoWidth&&node.videoHeight)setReady(true);
 }
 function original(){stop();resume.current={time:0,play:false};change('original');setReady(false);setNonce(value=>value+1);}
 return <><video ref={videoRef} key={id+':'+mode+':'+nonce} aria-label={name} src={mode==='original'?base+'/video':mode==='compatible'?base+'/playback?session='+session.current:undefined} poster={base+'/thumbnail'} controls={controls&&['original','compatible'].includes(mode)} playsInline preload="metadata" onLoadedMetadata={event=>{if(modeRef.current!=='compatible')return;const node=event.currentTarget;if(resume.current.time>0&&resume.current.time<node.duration)node.currentTime=resume.current.time;if(resume.current.play)void node.play().catch(()=>{});}} onLoadedData={decoded} onCanPlay={decoded} onPlaying={decoded} onError={event=>{
  if(!['original','compatible'].includes(modeRef.current))return;const code=event.currentTarget.error?.code;if(modeRef.current==='original'&&(code===3||code===4)){void compatibility();return;}setReady(false);change('failed');
 }}/>{!ready&&['original','compatible'].includes(mode)&&<span className="spinner"/>}{mode==='preparing'&&<div className="mobile-video-status" role="status"><span className="spinner"/><p>{t('正在准备兼容视频…')}{progress>0?` ${progress}%`:''}</p><small>{t('关闭后暂停，下次打开可继续；已生成的缓存会复用。')}</small></div>}{(mode==='failed'||mode==='paused')&&<div className="mobile-video-status" role="status"><p>{t(mode==='paused'?'视频准备已暂停，可继续准备。':'视频暂时无法播放，可尝试兼容播放。')}</p><button onClick={()=>void compatibility()}>{t(mode==='paused'?'继续准备':'重试兼容播放')}</button><small>{t('仍无法播放时，建议在电脑上使用其他播放器打开。')}</small></div>}{mode!=='original'&&<button className="mobile-video-action" onClick={original}>{t('使用原视频')}</button>}</>;
}
