import {useLayoutEffect,useRef} from 'react';

export function isDownSwipe(dx:number,dy:number){
 return dy>Math.abs(dx);
}

export function dismissDistance(dx:number,dy:number,rotated:boolean){
 return rotated?dx:dy;
}

export function dismissGesture(dx:number,dy:number,rotated:boolean){
 return rotated?dx>Math.abs(dy):isDownSwipe(dx,dy);
}

export function horizontalSwipe(dx:number,dy:number,rotated:boolean){
 return rotated?-dy:dx;
}

export function dismissProgress(distance:number,viewport:number){
 return Math.max(0,Math.min(1,distance/Math.max(1,viewport*.55)));
}

export function useViewerDismiss(id:string,rotated:boolean){
 const layer=useRef<HTMLDivElement>(null);
 const offset=useRef(0);
 const finish=useRef<ReturnType<typeof setTimeout>>();
 const closing=useRef(false);
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

 function render(distance:number,settling=false,dismissed=false){
  const overlay=layer.current?.parentElement;
  if(!overlay)return;
  const progress=dismissProgress(distance,rotated?overlay.clientWidth:overlay.clientHeight);
  overlay.dataset.dismissPhase=settling?'settling':'dragging';
  overlay.style.setProperty('--dismiss-travel',`${distance}px`);
  overlay.style.setProperty('--dismiss-rotated-travel',`${distance}px`);
  overlay.style.setProperty('--dismiss-scale',String(1-progress*.18));
  overlay.style.setProperty('--dismiss-media-radius',`${progress*24}px`);
  overlay.style.setProperty('--dismiss-radius',`${progress*24}px`);
  overlay.style.setProperty('--dismiss-backdrop',String(dismissed?0:1-progress*.9));
  overlay.style.setProperty('--dismiss-controls',String(dismissed?0:Math.max(0,1-progress*2.4)));
  overlay.style.setProperty('--dismiss-blur',`${progress*8}px`);
 }

 function reset(){
  clearTimeout(finish.current);
  finish.current=undefined;
  offset.current=0;
  closing.current=false;
  const overlay=layer.current?.parentElement;
  if(!overlay)return;
  delete overlay.dataset.dismissPhase;
  for(const property of ['--dismiss-travel','--dismiss-rotated-travel','--dismiss-scale','--dismiss-media-radius','--dismiss-radius','--dismiss-backdrop','--dismiss-controls','--dismiss-blur'])overlay.style.removeProperty(property);
 }
 useLayoutEffect(()=>{reset();return reset;},[id,rotated]);

 function drag(distance:number){
  if(closing.current||reduced())return;
  clearTimeout(finish.current);
  offset.current=Math.max(0,distance);
  render(offset.current);
 }

 function release(onDismiss?:()=>void){
  if(closing.current)return;
  const node=layer.current;
  if(!node||reduced()){
   reset();
   onDismiss?.();
   return;
  }
  if(!onDismiss&&!offset.current){reset();return;}
  clearTimeout(finish.current);
  closing.current=Boolean(onDismiss);
  // Commit the final drag sample before enabling the release transition.
  void node.getBoundingClientRect();
  render(onDismiss?(node.parentElement?.clientHeight??node.clientHeight)+1:0,true,Boolean(onDismiss));
  finish.current=setTimeout(()=>{
   if(onDismiss)onDismiss();
   else reset();
  },250);
 }

 return {layer,drag,release};
}
