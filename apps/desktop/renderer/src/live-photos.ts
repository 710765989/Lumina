import {useEffect,useState} from 'react';
let enabled=localStorage.getItem('lumina.livePhotos')!=='false';
type LiveInfo={videoId?:string};
const listeners=new Set<()=>void>(),cache=new Map<string,LiveInfo|null>(),pending=new Map<string,Promise<LiveInfo|null>>();
const verifiedPairs=new Map<string,string>(),pairListeners=new Set<()=>void>();let pairRevision=0;
export function useLivePhotoPairs(){const [value,setValue]=useState(pairRevision);useEffect(()=>{const update=()=>setValue(pairRevision);pairListeners.add(update);update();return()=>{pairListeners.delete(update);};},[]);return value;}
function updatePair(id:string,videoId?:string){if(verifiedPairs.get(id)===videoId)return;if(videoId)verifiedPairs.set(id,videoId);else verifiedPairs.delete(id);if(verifiedPairs.size>1024)verifiedPairs.delete(verifiedPairs.keys().next().value!);pairRevision++;for(const update of pairListeners)update();}
let revision=0;const invalidations=new Set<()=>void>();
export function useLivePhotoRevision(){const [value,setValue]=useState(revision);useEffect(()=>{const changed=()=>setValue(revision);invalidations.add(changed);return()=>{invalidations.delete(changed);};},[]);return value;}
let active=0;const waiting:Array<()=>void>=[];
export function setLivePhotos(value:boolean){localStorage.setItem('lumina.livePhotos',String(value));enabled=value;for(const listener of listeners)listener();}
export function useLivePhotos(){const [value,setValue]=useState(enabled);useEffect(()=>{const update=()=>setValue(enabled);listeners.add(update);return()=>{listeners.delete(update);};},[]);return value;}
export async function identifyLivePhoto(id:string,stamp:string){const generation=revision,key=id+':'+stamp+':'+generation;if(cache.has(key))return cache.get(key)!;if(pending.has(key))return pending.get(key)!;
 const work=(async()=>{if(active>=3)await new Promise<void>(resolve=>waiting.push(resolve));else active++;try{if(generation!==revision)return null;const result=await window.lumina.command({type:'media.livePhoto',id});const value:LiveInfo|null=result?{videoId:result.videoId}:null;if(generation===revision){cache.set(key,value);updatePair(id,value?.videoId);}if(cache.size>256)cache.delete(cache.keys().next().value!);return value;}finally{const next=waiting.shift();if(next)next();else active--;}})();pending.set(key,work);try{return await work;}finally{pending.delete(key);}
}
export function clearLivePhotos(){revision++;cache.clear();verifiedPairs.clear();pairRevision++;for(const update of pairListeners)update();for(const update of invalidations)update();}

function mediaDirectory(value:string){const normalized=value.replaceAll('\\','/');const at=normalized.lastIndexOf('/');return at<0?'':normalized.slice(0,at).toLocaleLowerCase();}
/** Only confirmed identifiers or detector results can hide a video card. */
export function collapseLivePhotoCompanions<T extends {id:string;absolutePath:string;kind:string;metadata?:Record<string,any>}>(items:T[]):T[]{
 const photos=new Set(items.filter(item=>item.kind==='photo').map(item=>item.id)),hidden=new Set<string>();
 for(const [photo,video] of verifiedPairs)if(photos.has(photo))hidden.add(video);
 const groups=new Map<string,{photos:T[];videos:T[]}>();
 for(const item of items){const identifier=item.metadata?.livePhotoIdentifier;if(typeof identifier!=='string'||!identifier)continue;const key=mediaDirectory(item.absolutePath)+'\0'+identifier.toLowerCase(),group=groups.get(key)??{photos:[],videos:[]};if(item.kind==='photo')group.photos.push(item);else if(item.kind==='video')group.videos.push(item);groups.set(key,group);}
 for(const group of groups.values())if(group.photos.length===1&&group.videos.length===1)hidden.add(group.videos[0]!.id);
 return hidden.size?items.filter(item=>item.kind!=='video'||!hidden.has(item.id)):items;
}

// Share one visibility observer and bound simultaneous video decoders. Static
// copies and off-screen media never allocate a live video element.
type LiveObserver={visible:boolean;playing:boolean;reported:boolean;viewer:boolean;playable:boolean;update:(visible:boolean,playing:boolean)=>void};
const observed=new Map<Element,LiveObserver>();let observer:IntersectionObserver|undefined,frame=0;
function refresh(){
 const ranked=[...observed].map(([node,item])=>{const rect=node.getBoundingClientRect(),clip=node.closest('.virtual-grid-viewport,.grouped-media-scroll,.page-content')?.getBoundingClientRect();const top=Math.max(0,clip?.top??0),bottom=Math.min(innerHeight,clip?.bottom??innerHeight),left=Math.max(0,clip?.left??0),right=Math.min(innerWidth,clip?.right??innerWidth);const area=item.visible?Math.max(0,Math.min(rect.bottom,bottom)-Math.max(rect.top,top))*Math.max(0,Math.min(rect.right,right)-Math.max(rect.left,left)):0;return {item,area,complete:rect.top>=top&&rect.bottom<=bottom&&rect.left>=left&&rect.right<=right,top:rect.top};}).sort((a,b)=>Number(b.item.viewer)-Number(a.item.viewer)||Number(b.complete)-Number(a.complete)||b.area-a.area||a.top-b.top);
 let slots=6;const states=ranked.map(({item,area})=>{const visible=document.visibilityState!=='hidden'&&area>0,playing=visible&&item.playable&&slots>0;if(playing)slots--;return {item,visible,playing};});
 for(const {item,visible,playing} of states.filter(row=>!row.playing).concat(states.filter(row=>row.playing)))if(item.playing!==playing||item.reported!==visible){item.playing=playing;item.reported=visible;item.update(visible,playing);}
}
function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;refresh();});}
export function observeLivePhoto(node:Element,viewer:boolean,playable:boolean,update:LiveObserver['update']){
 if(!observer){observer=new IntersectionObserver(entries=>{for(const entry of entries){const item=observed.get(entry.target);if(item)item.visible=entry.isIntersecting;}schedule();},{threshold:[0,.1,1]});document.addEventListener('scroll',schedule,{capture:true,passive:true});document.addEventListener('visibilitychange',schedule);window.addEventListener('resize',schedule,{passive:true});}
 observed.set(node,{visible:false,playing:false,reported:false,viewer,playable,update});observer.observe(node);
 return()=>{observer?.unobserve(node);observed.delete(node);if(!observed.size){observer?.disconnect();observer=undefined;document.removeEventListener('scroll',schedule,{capture:true});document.removeEventListener('visibilitychange',schedule);window.removeEventListener('resize',schedule);if(frame)cancelAnimationFrame(frame);frame=0;}else schedule();};
}
