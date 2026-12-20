import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useImage} from './use-image';
import {translator,type Language} from './i18n';
import {TransientNotice} from './TransientNotice';
import {viewerPoint} from './viewer-coordinates';
import {dismissDistance,dismissGesture,horizontalSwipe} from './viewer-dismiss';
import {cssTransform,fitTransform,zoomFrames,type Transform} from '../shared/zoom-motion';
type Point={x:number;y:number};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
export function ZoomablePhoto({id,name,width,height,language,onZoomChange,onSwipe,onDismissDrag,onDismissRelease,onTap,toolbarRoot,rotated=false}:{id:string;name:string;width:number|null;height:number|null;language:Language;onZoomChange:(zoomed:boolean)=>void;onSwipe:(direction:number)=>void;onDismissDrag:(distance:number)=>void;onDismissRelease:(dismiss:boolean)=>void;onTap?:()=>void;toolbarRoot:React.RefObject<HTMLDivElement|null>;rotated?:boolean}){
 const t=translator(language),root=useRef<HTMLDivElement>(null),[portalRoot,setPortalRoot]=useState<HTMLDivElement|null>(null),[viewport,setViewport]=useState({w:1,h:1}),[dimensions,setDimensions]=useState({w:width||640,h:height||640}),[transform,setTransform]=useState<Transform>({scale:1,x:0,y:0}),[full,setFull]=useState(false),[screenReady,setScreenReady]=useState(false),[fullReady,setFullReady]=useState(false);
 const [fullAttempt,setFullAttempt]=useState(0),[fullDecodeFailed,setFullDecodeFailed]=useState(false),[screenDecodeFailed,setScreenDecodeFailed]=useState(false);
 const thumb=useImage(`/api/media/${id}/thumbnail`),screen=useImage(`/api/media/${id}/preview`),original=useImage(full?`/api/media/${id}/preview-full`:null,fullAttempt),fullFailed=original.failed||fullDecodeFailed,screenFailed=screen.failed||screenDecodeFailed;
 const points=useRef(new Map<number,Point>()),gesture=useRef<{start:Point;pointerStart:Point;direction?:'down';rect:DOMRect;distance:number;center:Point;transform:Transform;pinched:boolean}>(),lastTap=useRef({time:0,x:0,y:0}),lastTouch=useRef(0),nativeRequested=useRef(false),current=useRef(transform);current.current=transform;
 const fit=Math.min(viewport.w/dimensions.w,viewport.h/dimensions.h,1),base={w:dimensions.w*fit,h:dimensions.h*fit},native=1/fit,maxScale=Math.max(4,native*2);
 function bounded(value:Transform){const x=Math.max(0,(base.w*value.scale-viewport.w)/2),y=Math.max(0,(base.h*value.scale-viewport.h)/2);return {...value,x:clamp(value.x,-x,x),y:clamp(value.y,-y,y)};}
 const plane=useRef<HTMLDivElement>(null),motion=useRef<Animation>(),[animating,setAnimating]=useState(false);
 function stopMotion(){
  const animation=motion.current;
  if(!animation)return;
  motion.current=undefined;animation.cancel();setAnimating(false);
 }
 function takeOver(){
  if(!motion.current||!plane.current)return current.current;
  const matrix=new DOMMatrixReadOnly(getComputedStyle(plane.current).transform);
  const visible={scale:matrix.a,x:matrix.e,y:matrix.f};
  stopMotion();nativeRequested.current=false;
  current.current=visible;setTransform(visible);
  return visible;
 }
 function apply(target:Transform,from?:Transform){
  stopMotion();current.current=target;setTransform(target);
  const node=plane.current;
  if(!from||!node?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const keys=zoomFrames(from,target).map(frame=>({transform:cssTransform(frame)}));
  const animation=node.animate(keys,{duration:target.scale>from.scale?310:270});
  motion.current=animation;setAnimating(true);
  animation.onfinish=()=>{if(motion.current===animation){motion.current=undefined;setAnimating(false);}};
 }
 useLayoutEffect(()=>()=>{motion.current?.cancel();motion.current=undefined;},[]);
 function move(factor:number,anchor:Point={x:0,y:0}){
  const old=takeOver(),scale=clamp(old.scale*factor,1,maxScale),ratio=scale/old.scale;
  nativeRequested.current=false;
  apply(bounded({scale,x:anchor.x-(anchor.x-old.x)*ratio,y:anchor.y-(anchor.y-old.y)*ratio}));
  if(scale>1.15&&base.w*scale*(window.devicePixelRatio||1)>Math.min(dimensions.w,2048))setFull(true);
 }
 function showFit(){nativeRequested.current=false;apply(fitTransform);}
 const nativeFocus=useRef({u:0,v:0,ax:0,ay:0});
 function nativeTransform(){const focus=nativeFocus.current;return bounded({scale:native,x:focus.ax*viewport.w-focus.u*dimensions.w,y:focus.ay*viewport.h-focus.v*dimensions.h});}
 function showNative(anchor:Point={x:0,y:0},animate=false){
  const old=takeOver();
  nativeFocus.current={u:(anchor.x-old.x)/(base.w*old.scale),v:(anchor.y-old.y)/(base.h*old.scale),ax:anchor.x/viewport.w,ay:anchor.y/viewport.h};
  nativeRequested.current=true;
  if(fullFailed){setFullDecodeFailed(false);setFullAttempt(value=>value+1);}
  setFull(true);apply(nativeTransform(),animate?old:undefined);
 }
 function doubleTap(anchor:Point){
  if(current.current.scale>1.01){nativeRequested.current=false;apply(fitTransform,takeOver());}
  else if(native<=1.01){
   const old=takeOver(),ratio=2/old.scale;
   nativeRequested.current=false;setFull(true);
   apply(bounded({scale:2,x:anchor.x-(anchor.x-old.x)*ratio,y:anchor.y-(anchor.y-old.y)*ratio}),old);
  }
  else showNative(anchor,true);
 }
 useLayoutEffect(()=>{const node=root.current;if(!node)return;const observer=new ResizeObserver(()=>setViewport({w:Math.max(1,node.clientWidth),h:Math.max(1,node.clientHeight)}));observer.observe(node);return()=>observer.disconnect();},[]);
 useLayoutEffect(()=>{setPortalRoot(toolbarRoot.current);},[toolbarRoot]);
 useEffect(()=>{if(!fullReady&&width&&height)setDimensions({w:width,h:height});},[width,height,fullReady]);
 useLayoutEffect(()=>{
  const old=current.current,target=nativeRequested.current?nativeTransform():bounded(old);
  if(target.scale!==old.scale||target.x!==old.x||target.y!==old.y)apply(target);
 },[dimensions.w,dimensions.h,viewport.w,viewport.h]);
 useLayoutEffect(()=>{onZoomChange(animating||transform.scale>1.01);},[animating,transform.scale,onZoomChange]);
 const tapTimer=useRef<ReturnType<typeof setTimeout>>(),moved=useRef(false);
 function cancelTap(){clearTimeout(tapTimer.current);tapTimer.current=undefined;}
 useEffect(()=>()=>cancelTap(),[]);
 useLayoutEffect(()=>{stopMotion();cancelTap();points.current.clear();gesture.current=undefined;lastTap.current.time=0;},[rotated]);
 function point(x:number,y:number,rect?:DOMRect){
  const node=root.current!;
  const surface=node.closest('.viewer-stage')??node;
  return viewerPoint(x,y,rect??surface.getBoundingClientRect(),node.clientWidth,node.clientHeight,rotated);
 }
 const wheel=useRef((event:WheelEvent)=>{});wheel.current=event=>{event.preventDefault();const p=point(event.clientX,event.clientY);move(Math.exp(-event.deltaY*.002),{x:p.x-viewport.w/2,y:p.y-viewport.h/2});};
 useEffect(()=>{const node=root.current;if(!node)return;const listener=(event:WheelEvent)=>wheel.current(event);node.addEventListener('wheel',listener,{passive:false});return()=>node.removeEventListener('wheel',listener);},[]);
 function down(event:React.PointerEvent){
  if((event.target as HTMLElement).closest('button'))return;
  event.preventDefault();cancelTap();moved.current=false;
  if(gesture.current?.direction==='down')onDismissDrag(0);
  const node=root.current!;
  node.setPointerCapture(event.pointerId);
  const rect=(node.closest('.viewer-stage')??node).getBoundingClientRect();
  const pointerStart=point(event.clientX,event.clientY,rect);
  points.current.set(event.pointerId,pointerStart);
  const [a,b]=points.current.values();
  if(!a)return;
  gesture.current={start:a,pointerStart,rect,distance:b?Math.hypot(b.x-a.x,b.y-a.y):0,center:b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a,transform:current.current,pinched:Boolean(b)};
 }
 function drag(event:React.PointerEvent){if(!points.current.has(event.pointerId)||!gesture.current)return;const g=gesture.current;points.current.set(event.pointerId,point(event.clientX,event.clientY,g.rect));const values=[...points.current.values()],a=values[0]!,b=values[1];const dx=a.x-g.start.x,dy=a.y-g.start.y;if(Math.hypot(dx,dy)>12)moved.current=true;
  if(motion.current){
   if(!b&&!moved.current)return;
   g.transform=takeOver();
  }
  if(b&&g.distance){g.pinched=true;nativeRequested.current=false;const scale=clamp(g.transform.scale*Math.hypot(b.x-a.x,b.y-a.y)/g.distance,1,maxScale),center={x:(a.x+b.x)/2,y:(a.y+b.y)/2},anchor={x:g.center.x-viewport.w/2,y:g.center.y-viewport.h/2},ratio=scale/g.transform.scale;
   setTransform(bounded({scale,x:anchor.x-(anchor.x-g.transform.x)*ratio+center.x-g.center.x,y:anchor.y-(anchor.y-g.transform.y)*ratio+center.y-g.center.y}));if(scale>1.15&&base.w*scale*(window.devicePixelRatio||1)>Math.min(dimensions.w,2048))setFull(true);
  }else if(g.transform.scale>1.01){
   if(moved.current)nativeRequested.current=false;
   setTransform(bounded({...g.transform,x:g.transform.x+a.x-g.start.x,y:g.transform.y+a.y-g.start.y}));
  }else if(!g.pinched&&moved.current){
   if(g.direction==='down'||dismissGesture(dx,dy,rotated)){g.direction='down';onDismissDrag(dismissDistance(dx,dy,rotated));}
  }
 }
 function up(event:React.PointerEvent){const g=gesture.current,was=points.current.size;if(!points.current.delete(event.pointerId))return;if(event.pointerType==='touch')lastTouch.current=Date.now();if(!g||points.current.size)return;
  gesture.current=undefined;
  if(event.type!=='pointerup'){if(g.direction==='down')onDismissRelease(false);return;}
  const p=point(event.clientX,event.clientY,g.rect),dx=p.x-g.start.x,dy=p.y-g.start.y,downDistance=dismissDistance(dx,dy,rotated),swipe=horizontalSwipe(dx,dy,rotated);
  if(!g.pinched&&!moved.current&&was===1&&Math.hypot(dx,dy)<12){const now=Date.now(),last=lastTap.current;if(event.pointerType==='touch'&&now-last.time<320&&Math.hypot(last.x-p.x,last.y-p.y)<30){cancelTap();doubleTap({x:p.x-viewport.w/2,y:p.y-viewport.h/2});lastTap.current={time:0,x:0,y:0};}else{lastTap.current={time:now,x:p.x,y:p.y};tapTimer.current=setTimeout(()=>onTap?.(),330);}}
  else if(g.direction==='down'){
   onDismissDrag(downDistance);
   onDismissRelease(downDistance>80&&(rotated?Math.abs(dy):Math.abs(dx))<70);
  }
  else if(!g.direction&&!g.pinched&&g.transform.scale<=1.01&&Math.abs(swipe)>60&&(rotated?Math.abs(dx):Math.abs(dy))<60)onSwipe(swipe>0?-1:1);
  else if(!g.direction&&!g.pinched&&g.transform.scale<=1.01&&dismissGesture(dx,dy,rotated)&&downDistance>80&&(rotated?Math.abs(dy):Math.abs(dx))<70){onDismissDrag(downDistance);onDismissRelease(true);}
 }
 const style:React.CSSProperties={width:base.w,height:base.h,transform:'translate(-50%,-50%)'};
 return <div ref={root} className="zoom-photo" data-zoom={transform.scale.toFixed(3)} data-full-ready={fullReady} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onDoubleClick={event=>{if((event.target as HTMLElement).closest('button'))return;event.preventDefault();cancelTap();if(Date.now()-lastTouch.current>500){const p=point(event.clientX,event.clientY);doubleTap({x:p.x-viewport.w/2,y:p.y-viewport.h/2});}}}>
  <div ref={plane} className="zoom-plane" style={{position:'absolute',inset:0,pointerEvents:'none',transform:cssTransform(transform)}}>
  {thumb.src&&<img className="zoom-bitmap zoom-placeholder" src={thumb.src} alt="" draggable={false} style={style}/>}
  {screen.src&&<img className={`zoom-bitmap${screenReady&&!fullReady?' is-ready':''}`} src={screen.src} alt={name} draggable={false} style={style} onLoad={event=>{setScreenReady(true);if(!width&&!fullReady)setDimensions({w:event.currentTarget.naturalWidth,h:event.currentTarget.naturalHeight});}} onError={()=>setScreenDecodeFailed(true)}/>}
  {original.src&&!fullDecodeFailed&&<img className={`zoom-bitmap${fullReady?' is-ready':''}`} src={original.src} alt={name} draggable={false} style={style} onLoad={event=>{setDimensions({w:event.currentTarget.naturalWidth,h:event.currentTarget.naturalHeight});setFullReady(true);}} onError={()=>setFullDecodeFailed(true)}/>}
  </div>
  {!screenReady&&!screenFailed&&<span className="zoom-progress" role="status">{t('正在加载清晰预览…')}</span>}
  {full&&!fullReady&&!fullFailed&&<span className="zoom-progress" role="status">{t('正在读取完整分辨率…')}</span>}
  {full&&!fullReady&&fullFailed&&<TransientNotice key={'full:'+fullAttempt} message="完整分辨率暂时无法加载，已保留当前预览。" language={language}/>}
  {screenFailed&&!full&&<TransientNotice message="预览加载失败，可点击 100% 重试完整分辨率。" language={language}/>}
  {portalRoot&&createPortal(<div className="photo-zoom-tools" onPointerDown={event=>event.stopPropagation()} onDoubleClick={event=>event.stopPropagation()}><button onClick={showFit} aria-label={t('显示全图')}>{t('显示全图')}</button><button onClick={()=>showNative()} aria-label={t('原图尺寸')}>100%</button><button onClick={()=>move(1/1.4)} aria-label={t('缩小')}>−</button><output aria-label={t('缩放比例')}>{Math.round(fit*transform.scale*100)}%</output><button onClick={()=>move(1.4)} aria-label={t('放大')}>+</button></div>,portalRoot)}
 </div>;
}
