import React,{useEffect,useState} from 'react';
import {translator,initialLanguage} from './i18n';
import {post,type MobileApi} from './TransferPanel';
type Item={id:string;name:string;kind:string;live?:'paired'|'embedded'};
function SharedMotion({api,item}:{api:MobileApi;item:Item}){
 const t=translator(initialLanguage());
 const [playing,setPlaying]=useState(true),[ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 const stop=()=>{setPlaying(false);setReady(false);};
 useEffect(()=>{
  const pause=()=>{if(document.hidden)stop();};
  document.addEventListener('visibilitychange',pause);
  return()=>document.removeEventListener('visibilitychange',pause);
 },[]);
 return <div className="shared-motion">
  <SharedImage api={api} item={item} watermarked={false} full/>
  {playing&&<video muted playsInline autoPlay loop className={ready?'ready':''} src={'/api/shared/media/'+item.id+'/live'}
   onPlaying={()=>setReady(true)} onError={()=>{stop();setFailed(true);}}
   onLoadedData={event=>{const node=event.currentTarget;void node.play().catch(()=>{if(node.isConnected)stop();});}}/>}
  <button type="button" aria-pressed={playing} onClick={()=>{if(playing)stop();else{setFailed(false);setPlaying(true);}}}>
   <span aria-hidden="true">{playing?'Ⅱ':'▶'}</span>{t(playing?'暂停实况':'播放实况')}
  </button>
  {failed&&<p role="status" className="live-fallback">{t('实况片段暂不能播放，已显示静态照片。')}</p>}
 </div>;
}
function useSharedReady(api:MobileApi,id:string,kind:string,wait:boolean){
 const key=JSON.stringify([id,kind,wait]),[status,setStatus]=useState({key,state:wait?'preparing':'ready'}),[error,setError]=useState('');
 const state=status.key===key?status.state:wait?'preparing':'ready',setState=(state:string)=>setStatus({key,state});
 useEffect(()=>{if(!wait){setState('ready');return;}let timer:ReturnType<typeof setTimeout>;const controller=new AbortController();setState('preparing');setError('');
  const check=async()=>{try{const result=await api<{state:string}>(`/api/shared/media/${id}/status?kind=${kind}`,{signal:controller.signal});if(controller.signal.aborted)return;setState(result.state);if(['preparing','paused'].includes(result.state))timer=setTimeout(()=>void check(),1000);}catch(e){if(!controller.signal.aborted){setState('failed');setError((e as Error).message);}}};void check();return()=>{controller.abort();clearTimeout(timer);};
 },[api,id,kind,wait]);return {ready:state==='ready',failed:state==='failed',error};
}
function SharedImage({api,item,watermarked,full=false}:{api:MobileApi;item:Item;watermarked:boolean;full?:boolean}){
 const t=translator(initialLanguage()),kind=full?'preview-full':'thumbnail',state=useSharedReady(api,item.id,kind,watermarked);
 return state.ready?<img loading="lazy" src={`/api/shared/media/${item.id}/${kind}`} alt={item.name}/>:<p role="status">{t(state.failed?state.error||'水印副本准备失败，请联系分享者':'正在准备水印副本…')}</p>;
}
function SharedVideo({api,item,watermarked}:{api:MobileApi;item:Item;watermarked:boolean}){
 const t=translator(initialLanguage()),state=useSharedReady(api,item.id,'video',watermarked);
 return state.ready?<video controls playsInline src={`/api/shared/media/${item.id}/video`}/>:<p role="status">{t(state.failed?state.error||'水印副本准备失败，请联系分享者':'正在准备水印副本…')}</p>;
}
function SharedDownload({api,item,watermarked}:{api:MobileApi;item:Item;watermarked:boolean}){
 const t=translator(initialLanguage()),[preparing,setPreparing]=useState(false),state=useSharedReady(api,item.id,'original',watermarked&&preparing);
 if(!watermarked&&item.live==='paired')return <a href={'/api/shared/media/'+item.id+'/live.zip'} download>{t('下载实况照片（ZIP）')}</a>;
 if(!watermarked||preparing&&state.ready)return <a href={`/api/shared/media/${item.id}/original`} download>{t(watermarked?'下载水印副本':'下载原文件')}</a>;
 return <button disabled={preparing} onClick={()=>setPreparing(true)}>{t(preparing?state.failed?'水印副本准备失败，请联系分享者':'正在准备水印副本…':'准备水印下载')}</button>;
}
export function SharedPage({api,secret}:{api:MobileApi;secret:string}){
 const t=translator(initialLanguage()),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[value,setValue]=useState<{expires:number;download:boolean;watermarked?:boolean;items:Item[]}>(),[current,setCurrent]=useState<string|null>(null),item=value?.items.find(v=>v.id===current);
 useEffect(()=>{
  if(!current)return;
  const body=document.body,root=document.documentElement;
  const previous=[body.style.overflow,root.style.overflow] as const;
  body.style.overflow=root.style.overflow='hidden';
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setCurrent(null);};
  window.addEventListener('keydown',close);
  return()=>{body.style.overflow=previous[0];root.style.overflow=previous[1];window.removeEventListener('keydown',close);};
 },[current]);
 return <main className="shared-page"><h1>Lumina · {t('口令分享')}</h1>{!value?<form className="mobile-panel" onSubmit={async event=>{event.preventDefault();if(busy)return;setBusy(true);try{setValue(await post(api,'/api/shared/access',{secret,password}));setPassword('');setError('');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><label>{t('分享口令，至少8个字符')}<input type="password" required maxLength={128} value={password} onChange={event=>setPassword(event.target.value)}/></label><button className="primary" disabled={busy}>{t('打开分享')}</button></form>:<><p>{t('有效期至 {0}',[new Date(value.expires).toLocaleString()])}</p>{value.watermarked&&<p>{t('此分享仅提供带水印的副本。')}</p>}<div className="shared-grid">{value.items.map(item=><article key={item.id}><button onClick={()=>setCurrent(item.id)}><SharedImage api={api} item={item} watermarked={Boolean(value.watermarked)}/><span>{item.live&&<b className="shared-live-label">◎ {t('实况')}</b>}{item.name}</span></button>{value.download&&<SharedDownload api={api} item={item} watermarked={Boolean(value.watermarked)}/>}</article>)}</div>{item&&<div className="shared-viewer" role="dialog" aria-modal="true" aria-label={item.name}><button autoFocus onClick={()=>setCurrent(null)}>{t('关闭')}</button>{item.kind==='video'?<SharedVideo key={item.id} api={api} item={item} watermarked={Boolean(value.watermarked)}/>:item.live&&!value.watermarked?<SharedMotion key={item.id} api={api} item={item}/>:<SharedImage key={item.id} api={api} item={item} watermarked={Boolean(value.watermarked)} full/>}</div>}</>}{error&&<p role="alert">{t(error)}</p>}<p>{t('分享内容可能随权限、有效期或撤销操作失效。')}</p><a href="/">Lumina</a></main>;
}
