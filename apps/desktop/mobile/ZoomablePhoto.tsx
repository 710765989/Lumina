import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useImage} from './use-image';
import {translator,type Language} from './i18n';
import {TransientNotice} from './TransientNotice';
import {viewerPoint} from './viewer-coordinates';
type Point={x:number;y:number};type Transform={scale:number;x:number;y:number};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
export function ZoomablePhoto({id,name,width,height,language,onZoomChange,onSwipe,onTap,rotated=false}:{id:string;name:string;width:number|null;height:number|null;language:Language;onZoomChange:(zoomed:boolean)=>void;onSwipe:(direction:number)=>void;onTap?:()=>void;rotated?:boolean}){
 const t=translator(language),root=useRef<HTMLDivElement>(null),[viewport,setViewport]=useState({w:1,h:1}),[dimensions,setDimensions]=useState({w:width||640,h:height||640}),[transform,setTransform]=useState<Transform>({scale:1,x:0,y:0}),[full,setFull]=useState(false),[screenReady,setScreenReady]=useState(false),[fullReady,setFullReady]=useState(false);
 const [fullAttempt,setFullAttempt]=useState(0),[fullDecodeFailed,setFullDecodeFailed]=useState(false),[screenDecodeFailed,setScreenDecodeFailed]=useState(false);
 const thumb=useImage(`/api/media/${id}/thumbnail`),screen=useImage(`/api/media/${id}/preview`),original=useImage(full?`/api/media/${id}/preview-full`:null,fullAttempt),fullFailed=original.failed||fullDecodeFailed,screenFailed=screen.failed||screenDecodeFailed;
 const points=useRef(new Map<number,Point>()),gesture=useRef<{start:Point;distance:number;center:Point;transform:Transform;pinched:boolean}>(),lastTap=useRef({time:0,x:0,y:0}),lastTouch=useRef(0),nativeRequested=useRef(false),current=useRef(transform);current.current=transform;
 const fit=Math.min(viewport.w/dimensions.w,viewport.h/dimensions.h,1),base={w:dimensions.w*fit,h:dimensions.h*fit},native=1/fit,maxScale=Math.max(4,native*2);
 function bounded(value:Transform){const x=Math.max(0,(base.w*value.scale-viewport.w)/2),y=Math.max(0,(base.h*value.scale-viewport.h)/2);return {...value,x:clamp(value.x,-x,x),y:clamp(value.y,-y,y)};}
 function move(scale:number,anchor:Point={x:0,y:0}){nativeRequested.current=false;setTransform(old=>{scale=clamp(scale,1,maxScale);const ratio=scale/old.scale;return bounded({scale,x:anchor.x-(anchor.x-old.x)*ratio,y:anchor.y-(anchor.y-old.y)*ratio});});if(scale>1.15&&base.w*scale*(window.devicePixelRatio||1)>Math.min(dimensions.w,2048))setFull(true);}
 function showFit(){nativeRequested.current=false;setTransform({scale:1,x:0,y:0});}
 const nativeFocus=useRef({u:0,v:0,ax:0,ay:0});
 function nativeTransform(){const focus=nativeFocus.current;return bounded({scale:native,x:focus.ax*viewport.w-focus.u*dimensions.w,y:focus.ay*viewport.h-focus.v*dimensions.h});}
 function showNative(anchor:Point={x:0,y:0}){const old=current.current;nativeFocus.current={u:(anchor.x-old.x)/(base.w*old.scale),v:(anchor.y-old.y)/(base.h*old.scale),ax:anchor.x/viewport.w,ay:anchor.y/viewport.h};nativeRequested.current=true;if(fullFailed){setFullDecodeFailed(false);setFullAttempt(value=>value+1);}setFull(true);setTransform(nativeTransform());}
 function doubleTap(anchor:Point){if(current.current.scale>1.01)showFit();else showNative(anchor);}
 useLayoutEffect(()=>{const node=root.current;if(!node)return;const observer=new ResizeObserver(()=>setViewport({w:Math.max(1,node.clientWidth),h:Math.max(1,node.clientHeight)}));observer.observe(node);return()=>observer.disconnect();},[]);
 useEffect(()=>{if(!fullReady&&width&&height)setDimensions({w:width,h:height});},[width,height,fullReady]);
 useEffect(()=>{setTransform(old=>nativeRequested.current?nativeTransform():bounded(old));},[dimensions.w,dimensions.h,viewport.w,viewport.h]);
 useEffect(()=>{onZoomChange(transform.scale>1.01);},[transform.scale,onZoomChange]);
 const tapTimer=useRef<ReturnType<typeof setTimeout>>(),moved=useRef(false);
 function cancelTap(){clearTimeout(tapTimer.current);tapTimer.current=undefined;}
 useEffect(()=>()=>cancelTap(),[]);
 useEffect(()=>{cancelTap();points.current.clear();gesture.current=undefined;},[rotated]);
 function point(x:number,y:number){const node=root.current!;return viewerPoint(x,y,node.getBoundingClientRect(),node.clientWidth,node.clientHeight,rotated);}
 const wheel=useRef((event:WheelEvent)=>{});wheel.current=event=>{event.preventDefault();const p=point(event.clientX,event.clientY);move(current.current.scale*Math.exp(-event.deltaY*.002),{x:p.x-viewport.w/2,y:p.y-viewport.h/2});};
 useEffect(()=>{const node=root.current;if(!node)return;const listener=(event:WheelEvent)=>wheel.current(event);node.addEventListener('wheel',listener,{passive:false});return()=>node.removeEventListener('wheel',listener);},[]);
 function down(event:React.PointerEvent){if((event.target as HTMLElement).closest('button'))return;event.preventDefault();cancelTap();moved.current=false;root.current?.setPointerCapture(event.pointerId);points.current.set(event.pointerId,point(event.clientX,event.clientY));const values=[...points.current.values()],a=values[0]!,b=values[1];gesture.current={start:a,distance:b?Math.hypot(b.x-a.x,b.y-a.y):0,center:b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a,transform:current.current,pinched:Boolean(b)};}
 function drag(event:React.PointerEvent){if(!points.current.has(event.pointerId)||!gesture.current)return;points.current.set(event.pointerId,point(event.clientX,event.clientY));const values=[...points.current.values()],a=values[0]!,b=values[1],g=gesture.current;if(Math.hypot(a.x-g.start.x,a.y-g.start.y)>12)moved.current=true;
  if(b&&g.distance){g.pinched=true;nativeRequested.current=false;const scale=clamp(g.transform.scale*Math.hypot(b.x-a.x,b.y-a.y)/g.distance,1,maxScale),center={x:(a.x+b.x)/2,y:(a.y+b.y)/2},anchor={x:g.center.x-viewport.w/2,y:g.center.y-viewport.h/2},ratio=scale/g.transform.scale;
   setTransform(bounded({scale,x:anchor.x-(anchor.x-g.transform.x)*ratio+center.x-g.center.x,y:anchor.y-(anchor.y-g.transform.y)*ratio+center.y-g.center.y}));if(scale>1.15&&base.w*scale*(window.devicePixelRatio||1)>Math.min(dimensions.w,2048))setFull(true);
  }else if(g.transform.scale>1.01)setTransform(bounded({...g.transform,x:g.transform.x+a.x-g.start.x,y:g.transform.y+a.y-g.start.y}));
 }
 function up(event:React.PointerEvent){const g=gesture.current,was=points.current.size;points.current.delete(event.pointerId);if(event.pointerType==='touch')lastTouch.current=Date.now();if(!g||points.current.size)return;
  if(event.type==='pointercancel'){gesture.current=undefined;return;}
  const p=point(event.clientX,event.clientY),dx=p.x-g.start.x,dy=p.y-g.start.y;
  if(!g.pinched&&!moved.current&&was===1&&Math.hypot(dx,dy)<12){const now=Date.now(),last=lastTap.current;if(event.pointerType==='touch'&&now-last.time<320&&Math.hypot(last.x-p.x,last.y-p.y)<30){cancelTap();doubleTap({x:p.x-viewport.w/2,y:p.y-viewport.h/2});lastTap.current={time:0,x:0,y:0};}else{lastTap.current={time:now,x:p.x,y:p.y};tapTimer.current=setTimeout(()=>onTap?.(),330);}}
  else if(!g.pinched&&g.transform.scale<=1.01&&Math.abs(dx)>60&&Math.abs(dy)<60)onSwipe(dx>0?-1:1);
  gesture.current=undefined;
 }
 const style:React.CSSProperties={width:base.w,height:base.h,transform:`translate(-50%,-50%) translate(${transform.x}px,${transform.y}px) scale(${transform.scale})`};
 return <div ref={root} className="zoom-photo" data-zoom={transform.scale.toFixed(3)} data-full-ready={fullReady} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onDoubleClick={event=>{if((event.target as HTMLElement).closest('button'))return;event.preventDefault();cancelTap();if(Date.now()-lastTouch.current>500){const p=point(event.clientX,event.clientY);doubleTap({x:p.x-viewport.w/2,y:p.y-viewport.h/2});}}}>
  {thumb.src&&<img className="zoom-bitmap zoom-placeholder" src={thumb.src} alt="" draggable={false} style={style}/>}
  {screen.src&&<img className={`zoom-bitmap${screenReady&&!fullReady?' is-ready':''}`} src={screen.src} alt={name} draggable={false} style={style} onLoad={event=>{setScreenReady(true);if(!width&&!fullReady)setDimensions({w:event.currentTarget.naturalWidth,h:event.currentTarget.naturalHeight});}} onError={()=>setScreenDecodeFailed(true)}/>}
  {original.src&&!fullDecodeFailed&&<img className={`zoom-bitmap${fullReady?' is-ready':''}`} src={original.src} alt={name} draggable={false} style={style} onLoad={event=>{setDimensions({w:event.currentTarget.naturalWidth,h:event.currentTarget.naturalHeight});setFullReady(true);}} onError={()=>setFullDecodeFailed(true)}/>}
  {!screenReady&&!screenFailed&&<span className="zoom-progress" role="status">{t('正在加载清晰预览…')}</span>}
  {full&&!fullReady&&!fullFailed&&<span className="zoom-progress" role="status">{t('正在读取完整分辨率…')}</span>}
  {full&&!fullReady&&fullFailed&&<TransientNotice key={'full:'+fullAttempt} message="完整分辨率暂时无法加载，已保留当前预览。" language={language}/>}
  {screenFailed&&!full&&<TransientNotice message="预览加载失败，可点击 100% 重试完整分辨率。" language={language}/>}
  <div className="photo-zoom-tools" onPointerDown={event=>event.stopPropagation()} onDoubleClick={event=>event.stopPropagation()}><button onClick={showFit} aria-label={t('显示全图')}>{t('显示全图')}</button><button onClick={()=>showNative()} aria-label={t('原图尺寸')}>100%</button><button onClick={()=>move(current.current.scale/1.4)} aria-label={t('缩小')}>−</button><output aria-label={t('缩放比例')}>{Math.round(fit*transform.scale*100)}%</output><button onClick={()=>move(current.current.scale*1.4)} aria-label={t('放大')}>+</button></div>
 </div>;
}
