import {hdrLabel,hdrPhotoSource,type HdrChoice} from './hdr-preview';
import {nativeTextCopy} from './text-copy';
import {useDesktopVisible} from './window-activity';
import {allowed} from './security-state';
import {LivePhoto} from './LivePhoto';
import {t,translateMessage,getLanguage} from './i18n';
import {releaseMediaResource} from './release-media';
import {ActionButton} from './ActionControls';
import {tagLabel} from '@lumina/contracts';
import {userErrorMessage} from './user-error';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {cssTransform,fitTransform,zoomFrames,type Transform} from '../../shared/zoom-motion';
import {uiMotionEnabled} from './useUiMotion';
import { type Media, mediaName, bytesText } from './media-types';
import { usePlayback, type PlaybackSource } from './usePlayback';
import {ViewerFilmstrip} from './ViewerFilmstrip';
import {ViewerContextMenu,type ViewerMenuAction} from './ViewerContextMenu';

function savedSlideshow(){
  try {const value=JSON.parse(localStorage.getItem('lumina.slideshow')??'{}');return {interval:[3,5,10,15,30].includes(value.interval)?value.interval:5,order:value.order==='random'?'random':'sequential',loop:value.loop!==false,transition:['fade','slide','random','none'].includes(value.transition)?value.transition:'fade',showExif:value.showExif===true,showDate:value.showDate===true,musicVolume:typeof value.musicVolume==='number'?Math.max(0,Math.min(1,value.musicVolume)):.25,displayId:typeof value.displayId==='string'?value.displayId:''};}catch{return {interval:5,order:'sequential',loop:true,transition:'fade',showExif:false,showDate:false,musicVolume:.25,displayId:''};}
}
type ImageSize={width:number;height:number};

function ViewerPhotoPlaceholder({src,viewport,longEdge,rotation,onDisplay}:{
 src:string;viewport:ImageSize;longEdge:number;rotation:number;onDisplay:()=>void;
}){
 const [size,setSize]=useState<ImageSize>();
 const [failed,setFailed]=useState(false);
 if(failed)return null;
 const rotated=rotation%180!==0;
 const factor=size?Math.min(
  viewport.width/(rotated?size.height:size.width),
  viewport.height/(rotated?size.width:size.height),
  longEdge>0?longEdge/Math.max(size.width,size.height):Number.POSITIVE_INFINITY,
 ):0;
 return <img className="viewer-photo-placeholder" src={src} alt="" aria-hidden="true" draggable={false} fetchPriority="high"
  style={{width:(size?.width??0)*factor,height:(size?.height??0)*factor,visibility:size?'visible':'hidden',
   transform:`translate(-50%,-50%) rotate(${rotation}deg)`}}
  onLoad={event=>{setSize({width:event.currentTarget.naturalWidth,height:event.currentTarget.naturalHeight});onDisplay();}}
  onError={()=>setFailed(true)}/>;
}

type Props = { thumbnails:Record<string,string>; onMediaAction?:(action:'copy'|'album'|'tags'|'hide'|'cover',item:Media)=>void|Promise<void>; onWindowChange?:(items:Media[])=>void; revision?:number; source?:PlaybackSource; item: Media; items: Media[]; slideshow: boolean; idle?:boolean; onChange: (item: Media) => void; onClose: () => void; onDelete: (id: string,permanent?:boolean) => void; onExport: (ids: string[]) => void; onNearEnd?: () => void };
export function MediaViewer({ onMediaAction,item, items, thumbnails, source, revision=0, onWindowChange, slideshow: initialSlide, idle=false, onChange, onClose, onDelete, onExport, onNearEnd }: Props) {
  const active=useDesktopVisible();
  const [saved]=useState(savedSlideshow);const [previewSession]=useState(()=>crypto.randomUUID());const [menu,setMenu]=useState<{x:number;y:number}|null>(null);
  const panel = useRef<HTMLDivElement>(null); const stage = useRef<HTMLDivElement>(null); const video = useRef<HTMLVideoElement>(null);
  const photoPlane=useRef<HTMLDivElement>(null),zoomAnimations=useRef<Animation[]>([]);
  const [zoom, setZoom] = useState(1); const [pan, setPan] = useState({ x: 0, y: 0 }); const [rotation, setRotation] = useState(0);
  const [natural, setNatural] = useState({ width: 1, height: 1 }); const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const [liveReady,setLiveReady]=useState(false);const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [nonce, setNonce] = useState(0);
  const [displayQuery]=useState(()=>window.matchMedia('(dynamic-range: high)'));
  const [highRange,setHighRange]=useState(displayQuery.matches);
  useEffect(()=>{
    const refresh=()=>setHighRange(displayQuery.matches);
    displayQuery.addEventListener('change',refresh);
    return()=>displayQuery.removeEventListener('change',refresh);
  },[displayQuery]);
  const [probe,setProbe]=useState<{key:string;metadata:Record<string,any>}>();
  const [selection,setSelection]=useState<{key:string;choice:HdrChoice}>();
  const photoKey=item.id+':'+(item.fingerprint??item.modifiedAtMs);
  const choice=selection?.key===photoKey?selection.choice:undefined;
  useEffect(()=>{
    if(choice!=='fallback'||!ready)return;
    const timer=window.setTimeout(()=>setSelection({key:photoKey,choice:'sdr'}),4000);
    return()=>window.clearTimeout(timer);
  },[choice,photoKey,ready]);
  const photoInfo=probe?.key===photoKey?{...item.metadata,...probe.metadata}:item.metadata;
  const photo={...item,metadata:photoInfo};
  const animated=Boolean(item.kind==='photo'&&photoInfo?.animated);
  const nativePhoto=hdrPhotoSource(photo,highRange,choice);
  const canSwitchPhoto=hdrPhotoSource(photo,true);
  useEffect(()=>{
    setSelection(undefined);
    if(item.kind!=='photo')return;
    let valid=true;
    void window.lumina.command({type:'media.animation',id:item.id}).then(metadata=>{
      if(valid)setProbe({key:photoKey,metadata});
    }).catch(()=>{});
    return()=>{valid=false;};
  },[photoKey]);
  const [fullImageId,setFullImageId]=useState<string|null>(null);const actualWanted=useRef(false);
  const fullResolution=fullImageId===item.id;
  const useOriginal=animated||nativePhoto;
  const photoSrc=useOriginal?window.lumina.mediaUrl('original',item.id):
   `${window.lumina.mediaUrl('preview',item.id)}?retry=${nonce}&full=${fullResolution?1:0}${nonce>0?'&session='+previewSession:''}`;
  const requestKey=photoKey+':'+photoSrc;
  const activePhotoRequest=useRef(requestKey);activePhotoRequest.current=requestKey;
  const [loadedPhotoKey,setLoadedPhotoKey]=useState('');
  const photoReady=loadedPhotoKey===requestKey;
  const displayed=item.kind==='photo'?photoReady:ready;
  const placeholderSrc=thumbnails[item.id]??window.lumina.mediaUrl('thumbnail',item.id)+'?cache-only=1&v='+encodeURIComponent(item.fingerprint??item.modifiedAtMs);
  const [displayedPlaceholder,setDisplayedPlaceholder]=useState('');
  const [retainedPreview,setRetainedPreview]=useState<{key:string;src:string}>();
  const fallbackSrc=retainedPreview?.key===photoKey?retainedPreview.src:placeholderSrc;
  const placeholderLongEdge=Math.max(Number(photoInfo?.width)||0,Number(photoInfo?.height)||0);
  useEffect(()=>{setError('');},[useOriginal]);
  const originalMetadata=useRef<Record<string,any>>({});const currentItem=useRef(item);currentItem.current=item;
  const [details, setDetails] = useState<any>(null); const [info, setInfo] = useState(false); const [saving, setSaving] = useState(false);
  const [slide, setSlide] = useState(initialSlide); const [paused, setPaused] = useState(false); const [interval, setIntervalSeconds] = useState(saved.interval); const [order, setOrder] = useState(saved.order); const [loop, setLoop] = useState(saved.loop); const [transition, setTransition] = useState(saved.transition);
  const showPlaceholder=active&&!slide&&item.kind==='photo'&&!photoReady&&!error;
  const hasPlaceholder=showPlaceholder&&displayedPlaceholder===fallbackSrc;
  const [subtitle, setSubtitle] = useState<string | null>(null); const [speed, setSpeed] = useState(1); const [aspect, setAspect] = useState('contain'); const [compatibleId,setCompatibleId]=useState<string|null>(null);const compatible=item.kind==='video' && compatibleId===item.id;
  const videoSwitch=useRef<{id:string;time:number;paused:boolean;muted:boolean;volume:number}>();
  const colorInfo=item.kind==='photo'?photoInfo:details?.id===item.id?details.metadata:item.metadata;
  const hdr=hdrLabel(colorInfo);
  function switchPreview(){
    setError('');setReady(false);
    if(item.kind==='photo'){
      setSelection({key:photoKey,choice:nativePhoto?'sdr':'original'});
      return;
    }
    const node=video.current;
    if(node&&node.readyState>=1){
      videoSwitch.current={id:item.id,time:node.currentTime,paused:node.paused,muted:node.muted,volume:node.volume};
      node.pause();
    }
    if(!compatible)generateCompatibility();
    else{setCompatibleId(null);setPlayerChoice(false);setNonce(value=>value+1);}
  }
  function restoreVideo(node:HTMLVideoElement){
    node.playbackRate=speed;
    const prior=videoSwitch.current;
    if(!prior||prior.id!==item.id)return;
    videoSwitch.current=undefined;
    node.muted=prior.muted;node.volume=prior.volume;
    if(prior.time>0)node.currentTime=Math.min(prior.time,Number.isFinite(node.duration)?node.duration:prior.time);
    if(prior.paused)node.pause();else void node.play().catch(()=>{});
  }
  const [playerChoice,setPlayerChoice]=useState(false);
  const compatibilitySession=useMemo(()=>crypto.randomUUID(),[item.id,nonce]);const [slowVideo,setSlowVideo]=useState(false);const [external,setExternal]=useState(false);const externalOpening=useRef(false);
  useEffect(()=>{externalOpening.current=false;setExternal(false);},[item.id,nonce]);
  useEffect(()=>{
    setSlowVideo(false);
    if(!active||item.kind!=='video'||ready||error||playerChoice||external||compatible)return;
    const timer=window.setTimeout(()=>setSlowVideo(true),8000);
    return()=>window.clearTimeout(timer);
  },[active,item.id,item.kind,ready,error,playerChoice,external,compatible]);
  useEffect(()=>{if(!compatible||!active)return;const id=item.id;return()=>{void window.lumina.command({type:'media.pauseCompatibility',id,session:compatibilitySession}).catch(()=>{});};},[item.id,compatible,compatibilitySession,active]);
  async function externalPlayer(action:'open-original'|'open-with'='open-original'){
    if(externalOpening.current)return;externalOpening.current=true;let opened=false;
    try{const result=await window.lumina.native({action,mediaIds:[item.id]});if(result?.opened===false)return;opened=true;setExternal(true);setPlayerChoice(false);setReady(false);setError('');if(video.current){video.current.pause();video.current.removeAttribute('src');video.current.load();}await window.lumina.command({type:'media.pauseCompatibility',id:item.id,session:compatibilitySession});}catch(reason){setError(userErrorMessage(reason));}finally{if(!opened)externalOpening.current=false;}
  }
  function generateCompatibility(){externalOpening.current=false;setExternal(false);setPlayerChoice(false);setError('');setReady(false);setCompatibleId(item.id);setNonce(value=>value+1);}
  const playerChoices=<span className="viewer-player-choices"><ActionButton permission="export" onClick={()=>externalPlayer('open-original')}>{t('使用默认播放器')}</ActionButton><ActionButton onClick={generateCompatibility}>{t('生成兼容视频')}</ActionButton><ActionButton permission="export" onClick={()=>externalPlayer('open-with')}>{t('使用其他播放器（手动选择）')}</ActionButton></span>;
  const [slideOptions,setSlideOptions]=useState(false);const [showExif,setShowExif]=useState(saved.showExif);const [showDate,setShowDate]=useState(saved.showDate);
  const [music,setMusic]=useState<{name:string;url:string}|null>(null);const audio=useRef<HTMLAudioElement>(null);const [optionError,setOptionError]=useState('');
  const [musicVolume,setMusicVolume]=useState(saved.musicVolume);const idleStarted=useRef(Date.now());const closeLatest=useRef(onClose);closeLatest.current=onClose;
  const [displays,setDisplays]=useState<Array<{id:number;label:string;primary:boolean}>>([]);const [displayId,setDisplayId]=useState(saved.displayId);const movedDisplay=useRef(false);
  const [isFullscreen,setIsFullscreen]=useState(false);const [controlsVisible,setControlsVisible]=useState(false);const controlTimer=useRef<number>();
  const presentation=isFullscreen;
  const toolbar=useRef<HTMLDivElement>(null);const strip=useRef<HTMLDivElement>(null);
  const bottomControlsHeight=useRef(128);const showControls=controlsVisible || info || slideOptions || Boolean(menu);
  useEffect(()=>{
    const measure=()=>{const toolbarHeight=toolbar.current?.getBoundingClientRect().height??52;const stripHeight=strip.current?.getBoundingClientRect().height??76;bottomControlsHeight.current=toolbarHeight+stripHeight;panel.current?.style.setProperty('--viewer-bottom-height',`${toolbarHeight+stripHeight}px`);panel.current?.style.setProperty('--viewer-strip-height',`${stripHeight}px`);};
    const observer=new ResizeObserver(measure);if(toolbar.current)observer.observe(toolbar.current);if(strip.current)observer.observe(strip.current);measure();return()=>observer.disconnect();
  },[]);
  useEffect(()=>{localStorage.setItem('lumina.slideshow',JSON.stringify({interval,order,loop,transition,showExif,showDate,musicVolume,displayId}));},[interval,order,loop,transition,showExif,showDate,musicVolume,displayId]);
  useEffect(()=>{let valid=true;void window.lumina.native({action:'last-music'}).then((value)=>{if(valid && value)setMusic(value);}).catch(()=>{});return()=>{valid=false;};},[]);
  useEffect(()=>{const changed=()=>{const full=document.fullscreenElement===panel.current;setIsFullscreen(full);setControlsVisible(false);window.clearTimeout(controlTimer.current);if(full){setInfo(false);setSlideOptions(false);}};document.addEventListener('fullscreenchange',changed);return()=>document.removeEventListener('fullscreenchange',changed);},[]);
  useEffect(()=>()=>{window.clearTimeout(controlTimer.current);if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});},[]);
  function revealControls(event:React.MouseEvent){if(!presentation)return;const near=event.clientY<80 || event.clientY>innerHeight-Math.max(170,bottomControlsHeight.current+80) || event.clientX<65 || event.clientX>innerWidth-65 || info || slideOptions;window.clearTimeout(controlTimer.current);if(near)setControlsVisible(true);else controlTimer.current=window.setTimeout(()=>setControlsVisible(false),600);}
  const actualTransition=useMemo(()=>transition==='random'?['fade','slide'][Math.floor(Math.random()*2)]:transition,[transition,item.id]);
  const dragging = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null); const [dragActive, setDragActive] = useState(false);
  const playback=usePlayback(item,items,source,onChange,revision);
  const index=playback.index;const visited=useRef(new Set<string>());const randomNext=useRef<string[]>([]);const preloaded=useRef(new Map<string,HTMLImageElement|HTMLVideoElement>());
  const filmstrip=playback.ready && playback.nearby.some((media)=>media.id===item.id) ? playback.nearby : [item];
  useEffect(()=>{onWindowChange?.(filmstrip);},[item.id,playback.nearby,playback.ready,onWindowChange]);
  useEffect(()=>{visited.current.clear();randomNext.current=[];},[slide,order,playback.ids]);
  useEffect(()=>{if(active)return;setReady(false);setLoadedPhotoKey('');setDisplayedPlaceholder('');for(const resource of preloaded.current.values())releaseMediaResource(resource);preloaded.current.clear();window.lumina.releaseImageMemory('viewer-hidden');if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});},[active]);
  const estimatedScale=natural.width>1&&!useOriginal&&!(fullResolution&&photoReady)?Math.max(1,placeholderLongEdge/Math.max(natural.width,natural.height)):1;
  const photoWidth=natural.width*estimatedScale,photoHeight=natural.height*estimatedScale;
  const rotated=rotation%180!==0;
  const fit=Math.min(viewport.width/(rotated?photoHeight:photoWidth),viewport.height/(rotated?photoWidth:photoHeight),1);
  const scale=fit*zoom;
  const basePhotoStyle={width:photoWidth*fit,height:photoHeight*fit,transform:`translate(-50%,-50%) rotate(${rotation}deg)`};
  const liveTransform=(value:Transform)=>`translate(-50%,-50%) translate(${value.x}px,${value.y}px) scale(${value.scale}) rotate(${rotation}deg)`;
  const photoTransform={scale:zoom,...pan};
  function move(step:number) { void playback.goTo(index+step,step); if(!source && index+step>=items.length-5)onNearEnd?.(); }
  function advance() {
    if(!playback.ready || playback.moving)return;
    if(order==='random'){
      visited.current.add(item.id);const planned=randomNext.current.shift();if(planned && playback.ids.includes(planned) && !visited.current.has(planned)){void playback.goTo(playback.ids.indexOf(planned));return;}let candidates=playback.ids.filter((id)=>!visited.current.has(id));
      if(!candidates.length && loop){visited.current.clear();candidates=playback.ids.filter((id)=>id!==item.id);if(!candidates.length)candidates=playback.ids;}
      if(candidates.length){const id=candidates[Math.floor(Math.random()*candidates.length)]!;void playback.goTo(playback.ids.indexOf(id));return;}
    } else if(playback.ids[index+1]){move(1);return;} else if(loop && playback.ids.length){void playback.goTo(0);return;}
    setSlide(false);setPaused(false);
  }
  async function fullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await panel.current?.requestFullscreen(); } catch (reason) { setError(userErrorMessage(reason)); } }
  useEffect(()=>{if(!idle)return;const exit=(event:Event)=>{if(event.type!=='mousemove' || Date.now()-idleStarted.current>1000){event.preventDefault();event.stopImmediatePropagation();closeLatest.current();}};for(const event of ['pointerdown','mousemove','keydown'])window.addEventListener(event,exit,true);return()=>{for(const event of ['pointerdown','mousemove','keydown'])window.removeEventListener(event,exit,true);};},[idle]);
  useEffect(()=>{if(!slideOptions)return;void window.lumina.native({action:'displays'}).then(setDisplays).catch((reason)=>setOptionError(userErrorMessage(reason)));},[slideOptions]);
  useEffect(()=>{if(!audio.current)return;if(active && slide && !paused && item.kind==='photo')void audio.current.play().catch((reason)=>setOptionError(t("音乐未能播放：{0}", [reason])));else audio.current.pause();},[music,slide,paused,item.kind,active]);
  useEffect(()=>{if(audio.current)audio.current.volume=musicVolume;},[music,musicVolume]);
  useEffect(()=>()=>{if(movedDisplay.current){const exit=document.fullscreenElement?document.exitFullscreen():Promise.resolve();void exit.catch(()=>{}).then(()=>window.lumina.native({action:'restore-display'})).catch(()=>{});}},[]);
  useLayoutEffect(()=>{stopZoomMotion();return stopZoomMotion;},[item.id,active]);
  useLayoutEffect(() => { dragging.current=null;setDragActive(false);videoSwitch.current=undefined;actualWanted.current=false;setZoom(1); setPan({ x: 0, y: 0 }); setRotation(0);setNatural({width:1,height:1});setRetainedPreview(undefined);setNonce(0); setReady(false); setError('');setMenu(null); setDetails(null); setCompatibleId(null);setPlayerChoice(false); setSubtitle(null); }, [item.id]);
  useEffect(() => { if (!stage.current) return; const observer = new ResizeObserver(([entry]) => { if (entry) setViewport({ width: entry.contentRect.width, height: entry.contentRect.height }); }); observer.observe(stage.current); return () => observer.disconnect(); }, []);
  useEffect(() => {
    if (!active || !info && !showExif && item.kind!=='video') return; let valid = true;
    void window.lumina.command({ type: 'media.details', id: item.id }).then((result) => { if (valid) {setDetails(result);originalMetadata.current={...result.metadata};} }).catch((reason) => setError(userErrorMessage(reason)));
    return () => { valid = false; };
  }, [item.id, info,showExif,active]);
  useEffect(()=>{
    if(!active||!playback.ready||!displayed)return;let valid=true;let nextIds:string[]=[];
    if(slide && order==='random'){
      const available=new Set(playback.ids);randomNext.current=randomNext.current.filter(id=>id!==item.id && available.has(id) && !visited.current.has(id));
      let candidates=playback.ids.filter(id=>id!==item.id && !visited.current.has(id) && !randomNext.current.includes(id));
      if(!candidates.length && !randomNext.current.length && loop){visited.current.clear();candidates=playback.ids.filter(id=>id!==item.id);}
      while(randomNext.current.length<3 && candidates.length){const at=Math.floor(Math.random()*candidates.length);randomNext.current.push(candidates.splice(at,1)[0]!);}nextIds=randomNext.current.slice(0,3);
    }else if(slide){for(let step=1;step<=Math.min(3,playback.ids.length-1);step++){const at=index+step;if(at<playback.ids.length)nextIds.push(playback.ids[at]!);else if(loop)nextIds.push(playback.ids[at%playback.ids.length]!);}}
    else nextIds=[playback.ids[index-1],playback.ids[index+1]].filter((id):id is string=>Boolean(id));
    const keep=new Set([item.id,...nextIds]);for(const [id,resource] of preloaded.current){if(!keep.has(id)){releaseMediaResource(resource);preloaded.current.delete(id);}}
    void (async()=>{const known=new Map([...items,...filmstrip].map(media=>[media.id,media]));const missing=nextIds.filter(id=>!known.has(id));if(missing.length){const rows:Media[]=await window.lumina.command({type:'media.playbackItems',mediaIds:missing});for(const row of rows)known.set(row.id,row);}if(!valid)return;
      for(const id of nextIds){const next=known.get(id);if(!next || preloaded.current.has(id))continue;
        if(next.kind==='photo'){const image=new Image();image.decoding='async';image.src=next.metadata?.animated||hdrPhotoSource(next,highRange)?window.lumina.mediaUrl('original',id):`${window.lumina.mediaUrl('preview',id)}?retry=0&full=0`;preloaded.current.set(id,image);void image.decode().catch(()=>{if(preloaded.current.get(id)===image)preloaded.current.delete(id);});}
        else if(slide){const resource=document.createElement('video');resource.preload='metadata';resource.muted=true;resource.src=window.lumina.mediaUrl('original',id);preloaded.current.set(id,resource);resource.load();}
      }
    })().catch(()=>{});return()=>{valid=false;};
  },[item.id,playback.nearby,playback.ready,playback.ids,slide,order,loop,index,active,displayed,highRange]);
  useEffect(()=>()=>{for(const resource of preloaded.current.values())releaseMediaResource(resource);preloaded.current.clear();window.lumina.releaseImageMemory('viewer-close');},[]);
  useEffect(()=>{const resource=panel.current?.querySelector<HTMLImageElement|HTMLVideoElement>('.viewer-photo,.viewer-video');return()=>{if(resource)releaseMediaResource(resource);};},[item.id,fullResolution,useOriginal,nonce,compatible,active]);
  useEffect(() => {
    if (!active || !slide || paused || !ready || item.kind === 'video' || !playback.ready || playback.moving) return;
    const timer = window.setTimeout(advance, interval * 1000); return () => window.clearTimeout(timer);
  }, [slide, paused, interval, item.id, playback.ids, order, loop, ready, playback.ready, playback.moving,active]);
  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed, item.id]);
  useLayoutEffect(()=>{if(actualWanted.current)setZoom(1/fit);},[fit]);
  useEffect(()=>{if(!active || !slide || !video.current)return;if(paused)video.current.pause();else if(video.current.ended)advance();else void video.current.play().catch(()=>{});},[slide,paused,item.id,ready,playback.ready,playback.moving,active]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if(document.querySelectorAll('[role="dialog"]').item(document.querySelectorAll('[role="dialog"]').length-1)!==panel.current)return;
      if (event.key === 'Escape') { event.preventDefault();event.stopImmediatePropagation();if(menu)setMenu(null);else onClose();return; }
      if((event.target as HTMLElement).closest('.viewer-context-menu'))return;
      if (event.key==='Tab' && isFullscreen)setControlsVisible(true);
      if ((event.target as HTMLElement).matches('input,textarea,select')) return;
      if ((event.target as HTMLElement).closest('[contenteditable=true]')) return;
      if (event.key === 'Enter' && !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();event.stopImmediatePropagation();void fullscreen();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); const step = event.key === 'ArrowLeft' ? -1 : 1;
        if (item.kind === 'video' && video.current) video.current.currentTime = Math.max(0, Math.min(video.current.duration || Infinity, video.current.currentTime + step * 5)); else move(step);
      }
      if (event.key === ' ') { event.preventDefault(); if (item.kind === 'video' && video.current) { if (video.current.paused) void video.current.play().catch(() => {}); else video.current.pause(); } else setPaused((value) => !value); }
      if (event.key.toLowerCase() === 'f') { event.preventDefault(); void fullscreen(); }
      if (event.key === 'Delete') { event.preventDefault(); void windowAction(()=>onDelete(item.id,event.shiftKey)); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') { if(event.defaultPrevented||nativeTextCopy(event))return;event.preventDefault(); void window.lumina.native({ action: event.shiftKey ? 'copy-original' : 'copy', mediaIds: [item.id] }).catch((reason) => setError(userErrorMessage(reason))); }
      if (event.key === 'Home')void playback.goTo(0); if (event.key === 'End')void playback.goTo(playback.ids.length-1,-1);
    };
    window.addEventListener('keydown', handler,true); return () => window.removeEventListener('keydown', handler,true);
  }, [item, items, index, onClose, onDelete,playback.ids,playback.ready,playback.moving,slide,isFullscreen,menu]);
  useEffect(()=>{const shortcut=(event:Event)=>{const action=(event as CustomEvent<string>).detail;setMenu(null);if(action==='refresh'){setError('');setNonce(value=>value+1);if(video.current)video.current.load();playback.retry();}};window.addEventListener('lumina-viewer-shortcut',shortcut);return()=>window.removeEventListener('lumina-viewer-shortcut',shortcut);},[item.id,index,playback.ready,playback.moving]);
  function stopZoomMotion(){
    for(const animation of zoomAnimations.current)animation.cancel();
    zoomAnimations.current=[];
  }
  function visibleZoom():Transform{
    if(!zoomAnimations.current.length||!photoPlane.current)return photoTransform;
    const matrix=new DOMMatrixReadOnly(getComputedStyle(photoPlane.current).transform);
    return {scale:matrix.a,x:matrix.e,y:matrix.f};
  }
  function zoomTarget(value:number,from:Transform,client?:{x:number;y:number}):Transform{
    if(value<=1)return {...fitTransform,scale:value};
    if(!client||!stage.current)return {scale:value,x:from.x,y:from.y};
    const rect=stage.current.getBoundingClientRect(),x=client.x-rect.left-rect.width/2,y=client.y-rect.top-rect.height/2;
    const ratio=value/from.scale;
    return {scale:value,x:x-(x-from.x)*ratio,y:y-(y-from.y)*ratio};
  }
  function applyPhotoZoom(target:Transform,from?:Transform){
    stopZoomMotion();
    setZoom(target.scale);setPan({x:target.x,y:target.y});
    const plane=photoPlane.current;
    if(!from||!plane?.animate||!uiMotionEnabled())return;
    const duration=target.scale>from.scale?310:270;
    const frames=zoomFrames(from,target);
    const animation=plane.animate(frames.map(value=>({transform:cssTransform(value)})),{duration});
    const live=stage.current?.querySelector<HTMLVideoElement>('.live-photo-viewer video');
    zoomAnimations.current=live?.animate?[animation,live.animate(frames.map(value=>({transform:liveTransform(value)})),{duration})]:[animation];
    animation.onfinish=()=>{if(zoomAnimations.current[0]===animation)stopZoomMotion();};
  }
  function changeZoom(next:number,client?:{x:number;y:number},from=visibleZoom()){
    actualWanted.current=false;
    applyPhotoZoom(zoomTarget(Math.min(Math.max(20,4/fit),Math.max(.1,next)),from,client));
  }
  function actualSize(client?:{x:number;y:number}){
    const from=visibleZoom(),native=1/fit;
    const wantsNative=!client||native>1.01;
    actualWanted.current=wantsNative;
    const value=wantsNative?native:2;
    if(!fullResolution&&!useOriginal){
      if(photoReady)setRetainedPreview({key:photoKey,src:photoSrc});
      setFullImageId(item.id);
    }
    applyPhotoZoom(client?zoomTarget(value,from,client):{scale:value,x:0,y:0},client?from:undefined);
  }
  function togglePhotoZoom(event:React.MouseEvent){
    if(item.kind!=='photo'||(event.target as HTMLElement).closest('button'))return;
    if(Math.abs(zoom-1)>.001){actualWanted.current=false;applyPhotoZoom(fitTransform,visibleZoom());}
    else if(natural.width>1||hasPlaceholder)actualSize({x:event.clientX,y:event.clientY});
  }
  function dragPhoto(event:React.PointerEvent){
    const drag=dragging.current;
    if(!drag||drag.x===event.clientX&&drag.y===event.clientY)return;
    if(zoomAnimations.current.length){
      const current=visibleZoom();
      actualWanted.current=false;applyPhotoZoom(current);
      dragging.current={x:event.clientX,y:event.clientY,panX:current.x,panY:current.y};
      return;
    }
    setPan({x:drag.panX+event.clientX-drag.x,y:drag.panY+event.clientY-drag.y});
  }
  function rotateView(){stopZoomMotion();setRotation(angle=>angle+90);}
  async function windowAction(action:()=>void|Promise<void>){try{if(document.fullscreenElement)await document.exitFullscreen();await action();}catch(reason){setError(userErrorMessage(reason));}}
  function menuActions():ViewerMenuAction[]{
    const photoLabels:Record<string,string>={'−':t("缩小"),'＋':t("放大"),[t('适应窗口')]:t("适应窗口"),'100%':'100%',[t('旋转')]:t("旋转")};
    const toolbarActions=Array.from(toolbar.current?.querySelectorAll<HTMLButtonElement>('button')??[]).filter(button=>!button.closest('.viewer-context-menu')).map(button=>({label:photoLabels[button.textContent??'']??button.textContent??'',disabled:button.disabled,run:()=>button.click()}));
    const adjustments=toolbarActions.filter(action=>Object.values(photoLabels).includes(action.label));
    const slides=toolbarActions.filter(action=>!adjustments.includes(action));
    const slideshow=slides.find(action=>action.label===t('幻灯片')||action.label===t('停止幻灯片'));
    const actions:ViewerMenuAction[]=[{label:t("详情"),run:()=>{setInfo(!info);setSlideOptions(false);}},{label:item.kind==='video'?t("复制文件"):t("复制图片"),run:()=>void windowAction(()=>onMediaAction?.('copy',item))}];
    if(slideshow)actions.push(slideshow);
    if(source?.scope==='album')actions.push({label:t("设置为封面"),run:()=>void windowAction(()=>onMediaAction?.('cover',item))});
    actions.push({label:t("在资源管理器中打开"),run:()=>void window.lumina.native({action:'show-file',mediaIds:[item.id]}).catch(error=>setError(userErrorMessage(error)))},{label:t("加入相册…"),run:()=>void windowAction(()=>onMediaAction?.('album',item))},{label:t("编辑标签…"),run:()=>void windowAction(()=>onMediaAction?.('tags',item))},...(allowed('manageHiddenMedia')?[{label:source?.scope==='library' && source.hiddenOnly?t("取消隐藏"):t("隐藏"),run:()=>void windowAction(()=>onMediaAction?.('hide',item))}]:[]),{label:item.kind==='video'?t("导出视频…"):t("导出原图…"),run:()=>void windowAction(()=>onExport([item.id])) });
    actions.push({label:isFullscreen?t("退出全屏"):t("全屏"),run:()=>void fullscreen()},{label:t("切换媒体"),children:[{label:t("上一项"),disabled:index<=0||!playback.ready||playback.moving,run:()=>move(-1)},{label:t("下一项"),disabled:index>=playback.ids.length-1||!playback.ready||playback.moving,run:()=>move(1)}]});
    if(adjustments.length)actions.push({label:t("图片调整"),children:adjustments});
    const remaining=slides.filter(action=>action!==slideshow);if(remaining.length)actions.push({label:item.kind==='video'?t("播放操作"):t("幻灯片操作"),children:remaining});
    const used=new Set(actions.flatMap(action=>[action.label,...(action.children??[]).map(child=>child.label)]));const extra=Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('.viewer-info button,.viewer-error button')??[]).filter(button=>!used.has(button.textContent??'') && button.textContent!==t('保存整理信息') && button.getAttribute('aria-label')!==t('关闭详情')).map(button=>({label:button.textContent??'',disabled:button.disabled,run:()=>button.click()}));if(extra.length)actions.push({label:t("更多操作"),children:extra});
    actions.push({label:t("删除"),danger:true,run:()=>void windowAction(()=>onDelete(item.id))});return actions;
  }
  return <div className="viewer-backdrop" style={active?undefined:{display:'none'}} onClick={(event)=>{if(event.target===event.currentTarget)onClose();}}><div ref={panel} onContextMenu={event=>{if((event.target as HTMLElement).closest('input,textarea,select'))return;event.preventDefault();setMenu({x:event.clientX,y:event.clientY});}} onMouseMove={revealControls} className={`media-viewer preview-panel transition-${actualTransition}${presentation?' presentation-mode':''}${item.kind==='video'?' video-mode':''}${showControls?' controls-visible':''}`} role="dialog" aria-modal="true" aria-label={t("媒体查看器")}>
    <div className="viewer-head"><strong>{mediaName(item)}</strong><span>{index + 1} / {playback.ids.length}</span><div className="viewer-tools">{item.kind==='video'&&hdr&&<span className="viewer-hdr"  title={highRange?t('当前屏幕报告支持 HDR，实际效果取决于解码器和系统设置。'):t('当前屏幕未报告 HDR 支持。')}>{hdr}</span>}
      {(canSwitchPhoto||item.kind==='video'&&hdr&&!external)&&<ActionButton onClick={switchPreview}>{(item.kind==='photo'?nativePhoto:!compatible)?t('使用 SDR 预览'):t('使用 HDR 原片')}</ActionButton>}<ActionButton onClick={() => {setInfo(!info);setSlideOptions(false);}}>{t("详情")}</ActionButton><ActionButton onClick={() => windowAction(()=>onExport([item.id]))}>{t("导出")}</ActionButton><ActionButton title={t("回车切换全屏")} onClick={() => fullscreen()}>{isFullscreen?t("退出全屏"):t("全屏")}</ActionButton><ActionButton aria-label={t("关闭")} onClick={onClose}>{t("关闭")}</ActionButton></div></div>
    <div className="viewer-content"><ActionButton className="viewer-nav previous" disabled={index <= 0 || !playback.ready || playback.moving} onClick={() => move(-1)}>‹</ActionButton><div ref={stage} className={dragActive ? 'viewer-stage dragging' : 'viewer-stage'} onWheel={event=>{if(item.kind!=='photo')return;const from=visibleZoom();changeZoom(from.scale*(event.deltaY<0?1.2:1/1.2),{x:event.clientX,y:event.clientY},from);}} onDoubleClick={togglePhotoZoom} onPointerDown={(event) => { if(item.kind!=='photo'||visibleZoom().scale<=1||event.button!==0||(event.target as HTMLElement).closest('button'))return; event.currentTarget.setPointerCapture(event.pointerId); dragging.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }; setDragActive(true); }} onPointerMove={dragPhoto} onPointerUp={() => { dragging.current = null; setDragActive(false); }} onPointerCancel={() => { dragging.current = null; setDragActive(false); }}>
      {active&&item.kind==='photo'&&<div key={item.id} ref={photoPlane} className="viewer-photo-plane" style={{transform:cssTransform(photoTransform)}}>
      {showPlaceholder&&<ViewerPhotoPlaceholder key={fallbackSrc} src={fallbackSrc} viewport={viewport}
        longEdge={placeholderLongEdge} rotation={rotation} onDisplay={()=>setDisplayedPlaceholder(fallbackSrc)}/>}
      <img key={requestKey}
        className={photoReady?'viewer-photo ready'+(!slide&&(displayedPlaceholder===fallbackSrc||retainedPreview?.key===photoKey)?' replaces-thumbnail':''):'viewer-photo'} src={photoSrc} alt={mediaName(item)} draggable={false} fetchPriority="high" style={basePhotoStyle} onLoad={(event) => { if(activePhotoRequest.current!==requestKey)return;setNatural({width:event.currentTarget.naturalWidth,height:event.currentTarget.naturalHeight});setLoadedPhotoKey(requestKey);setReady(true); }} onError={() => {
        if(activePhotoRequest.current!==requestKey)return;
        setLoadedPhotoKey('');setReady(false);
        if(nativePhoto){setSelection({key:photoKey,choice:'fallback'});setError('');return;}
        setError(t("无法解码或读取照片，请检查文件和目录后重试。"));
      }} /></div>}
      {active&&item.kind==='video'&&!playerChoice&&!external&&<video key={`${item.id}-${compatible}-${nonce}`} ref={video} className="viewer-video" style={['16/9','4/3'].includes(aspect) ? {position:'absolute',left:'50%',top:'50%',transform:'translate(-50%,-50%)',width:Math.min(viewport.width,viewport.height*(aspect==='16/9'?16/9:4/3)),height:Math.min(viewport.height,viewport.width/(aspect==='16/9'?16/9:4/3)),objectFit:'fill'} : {objectFit:aspect==='cover'?'cover':'contain'}} src={window.lumina.mediaUrl(compatible ? 'playback' : 'original', item.id)+(compatible?'?session='+compatibilitySession:'')} controls={!presentation || showControls} muted={idle} autoPlay={!(videoSwitch.current?.id===item.id&&videoSwitch.current.paused)} preload="metadata" onLoadedMetadata={event=>restoreVideo(event.currentTarget)} onLoadedData={event => {if(currentItem.current.id!==item.id)return;if(!event.currentTarget.videoWidth||!event.currentTarget.videoHeight){setReady(false);setPlayerChoice(true);}else setReady(true);}} onError={event => {if(currentItem.current.id!==item.id||externalOpening.current)return;setReady(false);const code=event.currentTarget.error?.code;if(!compatible && (code===3 || code===4)){setError('');setPlayerChoice(true);}else setError(compatible ? t("兼容预览生成或播放失败，请检查任务状态。") : t("视频读取失败，请检查文件和目录后重试。")); }} onEnded={() => { if (slide && !paused) advance(); }}>{subtitle && <track kind="subtitles" src={subtitle} srcLang="zh" label={t("本地字幕")} default />}</video>}
      {item.kind==='photo'&&hdr&&<span className="photo-hdr-badge viewer-hdr" aria-label={hdr}>HDR</span>}
      {active&&item.kind==='photo'&&<LivePhoto key={item.id} id={item.id} stamp={item.fingerprint??String(item.modifiedAtMs)} viewer onPlaybackChange={setLiveReady} playbackStyle={natural.width>1?{...basePhotoStyle,position:'absolute',left:'50%',top:'50%',transform:liveTransform(photoTransform)}:undefined}/>}
      {!displayed && !error && !playerChoice && !liveReady && <span className={hasPlaceholder?'viewer-loading with-thumbnail':'viewer-loading'} role="status">{external?t("已交给播放器打开；Lumina 中的播放与兼容准备已暂停。"): compatible ? t("正在准备兼容视频，关闭后暂停，再次打开继续…")
       :slowVideo?t('视频仍在加载，请稍候…'):hasPlaceholder?t('正在加载清晰预览…'):t("正在加载…")}{external&&<><br/><ActionButton onClick={()=>{externalOpening.current=false;setExternal(false);setPlayerChoice(false);setNonce(value=>value+1);}}>{t("继续准备")}</ActionButton></>}</span>}
      {choice==='fallback'&&ready&&!error&&<span className="viewer-hdr-note" role="status">{t('原片无法直接显示，已切换至 SDR 预览。')}</span>}
      {slide && (showExif || showDate) && <div className="slideshow-overlay">{showDate && <strong>{new Date(item.capturedAtMs ?? item.modifiedAtMs).toLocaleDateString(getLanguage(),{year:'numeric',month:'long',day:'numeric'})}</strong>}{showExif && <span>{[details?.metadata?.camera,details?.metadata?.lens,details?.metadata?.iso && `ISO ${details.metadata.iso}`,details?.metadata?.aperture && `f/${details.metadata.aperture}`,details?.metadata?.exposure && `${details.metadata.exposure}s`].filter(Boolean).join(' · ') || t("无相机信息")}</span>}</div>}
      {(error||playerChoice) && !liveReady && <div className="viewer-error" role="alert"><strong>{item.kind==='video'?t("此视频无法直接播放"):t("媒体暂时无法预览")}</strong>{error?<p>{translateMessage(error)}</p>:playerChoice&&<p>{t("可使用外部播放器，或生成兼容视频后在 Lumina 中播放。")}</p>}{item.kind==='video'?playerChoices:<div><ActionButton onClick={() => { setError(''); setNonce((value) => value + 1); if (video.current) video.current.load(); }}>{t("重试")}</ActionButton><ActionButton onClick={() => window.lumina.native({ action: 'open-original', mediaIds: [item.id] }).catch((reason) => setError(userErrorMessage(reason)))}>{t("打开原文件")}</ActionButton></div>}</div>}
    </div><ActionButton className="viewer-nav next" disabled={index < 0 || index >= playback.ids.length - 1 || !playback.ready || playback.moving} onClick={() => move(1)}>›</ActionButton>
    {info && <aside className="viewer-info"><div className="viewer-info-head"><h3>{t("媒体详情")}</h3><ActionButton aria-label={t("关闭详情")} onClick={()=>setInfo(false)}>×</ActionButton></div>{details ? <><label>{t("显示名称")}<input value={details.metadata?.displayName ?? ''} placeholder={mediaName(item)} onChange={(event) => setDetails({ ...details, metadata: { ...details.metadata, displayName: event.target.value } })} /></label><dl><dt>{t("原文件名")}</dt><dd>{item.absolutePath.split(/[\\/]/u).pop()}</dd><dt>{t("原始路径")}</dt><dd>{item.absolutePath}</dd><dt>{t("拍摄时间")}</dt><dd>{details.capturedAtMs ? new Date(details.capturedAtMs).toLocaleString(getLanguage()) : t("未知")}</dd><dt>{t("分辨率 / 体积")}</dt><dd>{details.metadata?.width ? `${details.metadata.width} × ${details.metadata.height}` : t("未知")} · {bytesText(item.sizeBytes)}</dd>{hdr&&<><dt>{t('动态范围')}</dt><dd>{hdr}</dd><dt>{t('当前显示来源')}</dt><dd>{(item.kind==='photo'?nativePhoto:!compatible)?t('原片'):t('SDR 预览')}</dd><dt>{t('屏幕能力')}</dt><dd>{highRange?t('已报告 HDR 支持'):t('未报告 HDR 支持')}</dd></>}<dt>{t("相机 / 镜头")}</dt><dd>{details.metadata?.camera || t("未知")} / {details.metadata?.lens || t("未知")}</dd><dt>{t("拍摄参数")}</dt><dd>ISO {details.metadata?.iso ?? t("未知")} · f/{details.metadata?.aperture ?? t("未知")} · {details.metadata?.exposure ?? t("未知")}s · {details.metadata?.focalLength ?? t("未知")}mm</dd><dt>{t("标签")}</dt><dd>{details.tags?.map((tag: any) => tagLabel(tag)).join(' · ') || t("无")}</dd><dt>{t("相册")}</dt><dd>{details.albums?.map((album: any) => album.name).join(' · ') || t("无")}</dd></dl><label className="check-label"><input type="checkbox" checked={details.metadata?.favorite ?? false} onChange={(event) => setDetails({ ...details, metadata: { ...details.metadata, favorite: event.target.checked } })} />{t("收藏")}</label><label>{t("评分")}<select value={details.metadata?.rating ?? 0} onChange={(event) => setDetails({ ...details, metadata: { ...details.metadata, rating: Number(event.target.value) } })}>{[0, 1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating ? t("{0} 星", [rating]) : t("未评分")}</option>)}</select></label>{['country', 'region', 'city'].map((field, i) => <label key={field}>{[t("国家/地区代码"), t("省/州"), t("城市")][i]}<input value={details.metadata?.[field] ?? ''} onChange={(event) => setDetails({ ...details, metadata: { ...details.metadata, [field]: event.target.value } })} /></label>)}<ActionButton disabled={saving} onClick={async () => { setSaving(true); try { const savedId=item.id;const metadata=details.metadata;const defaults:Record<string,any>={displayName:'',favorite:false,rating:0,country:'',region:'',city:''};const changes=Object.fromEntries(Object.keys(defaults).filter((key)=>(metadata[key] ?? defaults[key])!==(originalMetadata.current[key] ?? defaults[key])).map((key)=>[key,metadata[key] ?? defaults[key]]));if(Object.keys(changes).length)await window.lumina.command({type:'media.attributes',id:savedId,...changes});const saved=await window.lumina.command({type:'media.details',id:savedId});if(currentItem.current.id===savedId){setDetails(saved);originalMetadata.current={...saved.metadata};onChange({...currentItem.current,metadata:saved.metadata});} } catch (reason) { setError(userErrorMessage(reason)); } finally { setSaving(false); } }}>{t("保存整理信息")}</ActionButton></> : <p>{t("正在读取…")}</p>}</aside>}
    {slideOptions && <aside className="viewer-info slideshow-settings"><h3>{t("幻灯片设置")}</h3><label className="check-label"><input type="checkbox" checked={showDate} onChange={(event)=>setShowDate(event.target.checked)} />{t("显示日期分组标题")}</label><label className="check-label"><input type="checkbox" checked={showExif} onChange={(event)=>setShowExif(event.target.checked)} />{t("叠加 EXIF 信息")}</label><div className="music-picker"><label>{t("背景音乐")}</label><span>{music?.name ?? t("未选择")}</span><ActionButton onClick={async()=>{try{const picked=await window.lumina.native({action:'pick-music'});if(picked){setOptionError('');setMusic(picked);}}catch(reason){setOptionError(userErrorMessage(reason));}}}>{t("选择音乐")}</ActionButton>{music && <ActionButton onClick={()=>{setMusic(null);return window.lumina.native({action:'forget-music'}).catch(()=>{});}}>{t("移除音乐")}</ActionButton>}</div><label>{t("音乐音量")}<input type="range" aria-label={t("音乐音量")} min="0" max="1" step="0.05" value={musicVolume} onChange={(event)=>setMusicVolume(Number(event.target.value))} /></label><p>{t("音乐循环播放，暂停幻灯片或播放视频时暂停音乐。")}</p><label>{t("全屏显示器")}<select aria-label={t("全屏显示器")} value={displayId} onChange={(event)=>setDisplayId(event.target.value)}><option value="">{t("选择显示器")}</option>{displays.map((display)=><option value={display.id} key={display.id}>{display.primary?t("主显示器 · "):''}{display.label}</option>)}</select></label><ActionButton disabled={!displayId} onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();await window.lumina.native({action:'move-display',displayId:Number(displayId)});movedDisplay.current=true;await panel.current?.requestFullscreen();}catch(reason){setOptionError(userErrorMessage(reason));}}}>{t("在此显示器全屏")}</ActionButton><p>{t("关闭查看器后恢复原窗口位置。闲置播放可在常规设置中开启。")}</p>{optionError && <p role="status">{optionError}</p>}</aside>}
    </div>
    <div ref={toolbar} className="viewer-controls">{!playback.ready && !playback.error && <span role="status">{t("正在读取完整播放列表…")}</span>}{playback.error && <span role="status">{playback.error}<ActionButton onClick={playback.retry}>{t("重试播放列表")}</ActionButton></span>}{item.kind === 'photo' ? <><ActionButton onClick={() => changeZoom(zoom / 1.2)}>−</ActionButton><span>{Math.round(scale * 100)}%</span><ActionButton onClick={() => changeZoom(zoom * 1.2)}>＋</ActionButton><ActionButton onClick={() => changeZoom(1)}>{t("适应窗口")}</ActionButton><ActionButton onClick={()=>actualSize()}>100%</ActionButton><ActionButton title={t("仅旋转视图，不修改原文件")} onClick={rotateView}>{t("旋转")}</ActionButton></> : <><label>{t("倍速")}<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>{[0.5, 1, 1.25, 1.5, 2].map((value) => <option value={value} key={value}>{value}×</option>)}</select></label><label>{t("画面")}<select value={aspect} onChange={(event) => setAspect(event.target.value)}><option value="contain">{t("适应")}</option><option value="cover">{t("填充")}</option><option value="16/9">16:9</option><option value="4/3">4:3</option></select></label><ActionButton onClick={async () => { try { const result = await window.lumina.native({ action: 'pick-subtitle' }); if (result) setSubtitle(result); } catch(reason) { setError(userErrorMessage(reason)); } }}>{t("加载字幕")}</ActionButton></>}
      <ActionButton onClick={() => { setSlide(!slide); setPaused(false); }}>{slide ? t("停止幻灯片") : t("幻灯片")}</ActionButton>{slide && <><ActionButton onClick={() => setPaused(!paused)}>{paused ? t("继续") : t("暂停")}</ActionButton><label>{t("间隔")}<select value={interval} onChange={(event) => setIntervalSeconds(Number(event.target.value))}>{[3, 5, 10, 15, 30].map((seconds) => <option value={seconds} key={seconds}>{seconds}{t("秒")}</option>)}</select></label><select value={order} onChange={(event) => setOrder(event.target.value)}><option value="sequential">{t("顺序播放")}</option><option value="random">{t("随机播放")}</option></select><select value={transition} onChange={(event) => setTransition(event.target.value)}><option value="fade">{t("淡入淡出")}</option><option value="slide">{t("推拉")}</option><option value="random">{t("随机转场")}</option><option value="none">{t("无转场")}</option></select><ActionButton onClick={()=>{setSlideOptions(!slideOptions);setInfo(false);}}>{t("幻灯片设置")}</ActionButton><label><input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} />{t("循环")}</label></>}
    </div>
    {active && music && <audio ref={audio} src={music.url} loop onError={()=>setOptionError(t("无法解码这首音乐，请更换文件"))} />}
    {menu && <ViewerContextMenu x={menu.x} y={menu.y} actions={menuActions()} onClose={()=>setMenu(null)}/>}
    {active&&<ViewerFilmstrip key={playback.snapshotKey} includeHidden={source?.scope==='library'&&source.hiddenOnly}
     ids={playback.ids} item={item} known={playback.loaded} nearby={playback.nearby} playlistReady={playback.ready}
     thumbnails={thumbnails} stripRef={strip} onSelect={at=>void playback.goTo(at)}/>}
  </div></div>;
}

