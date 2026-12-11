import {it,expect,vi} from 'vitest';
it('limits live decoders to six, reprioritizes complete visible photos and releases hidden pages',async()=>{
 const events=new Map<string,()=>void>(),frames:Array<()=>void>=[],storage=new Map<string,string>();let intersect:(entries:any[])=>void=()=>{};
 vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)});
 const doc={visibilityState:'visible',addEventListener:(key:string,fn:()=>void)=>events.set(key,fn),removeEventListener:(key:string)=>events.delete(key)};
 vi.stubGlobal('document',doc);vi.stubGlobal('window',{addEventListener:()=>{},removeEventListener:()=>{}});vi.stubGlobal('innerHeight',1000);vi.stubGlobal('innerWidth',1000);
 vi.stubGlobal('requestAnimationFrame',(fn:()=>void)=>{frames.push(fn);return frames.length;});vi.stubGlobal('cancelAnimationFrame',()=>{});
 vi.stubGlobal('IntersectionObserver',class {constructor(fn:(entries:any[])=>void){intersect=fn;}observe(){}unobserve(){}disconnect(){}});
 const {observeLivePhoto,setLivePhotos}=await import('../apps/desktop/renderer/src/live-photos');
 const states=new Map<number,boolean>(),rects=Array.from({length:8},(_,i)=>({top:10+i*100,bottom:90+i*100,left:10,right:90}));
 const nodes=rects.map((_,i)=>({getBoundingClientRect:()=>rects[i],closest:()=>null})),stops=nodes.map((node,i)=>observeLivePhoto(node as any,false,true,(_visible,playing)=>states.set(i,playing)));
 const flush=()=>{while(frames.length)frames.shift()!();};
 try{
  intersect(nodes.map(target=>({target,isIntersecting:true})));flush();expect([...states.values()].filter(Boolean)).toHaveLength(6);expect(states.get(0)).toBe(true);expect(states.get(6)??false).toBe(false);
  rects[0]={top:-79,bottom:1,left:10,right:90};events.get('scroll')!();flush();expect(states.get(0)).toBe(false);expect(states.get(6)).toBe(true);
  const stopViewer=observeLivePhoto(nodes[7] as any,true,true,(_visible,playing)=>states.set(7,playing));intersect([{target:nodes[7],isIntersecting:true}]);flush();expect(states.get(7)).toBe(true);expect([...states.values()].filter(Boolean)).toHaveLength(6);stopViewer();flush();
  doc.visibilityState='hidden';events.get('visibilitychange')!();flush();expect([...states.entries()].filter(([id,value])=>id!==7&&value)).toHaveLength(0);
  setLivePhotos(false);expect(storage.get('lumina.livePhotos')).toBe('false');setLivePhotos(true);expect(storage.get('lumina.livePhotos')).toBe('true');
 }finally{for(const stop of stops)stop();vi.unstubAllGlobals();}
});
it('keeps same-name independent files separate and collapses only proven pairs within the current list',async()=>{
 vi.resetModules();vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{}});vi.stubGlobal('window',{lumina:{command:async()=>({videoId:'clip'})}});
 try{
  const {collapseLivePhotoCompanions,identifyLivePhoto,clearLivePhotos}=await import('../apps/desktop/renderer/src/live-photos');
  const photo={id:'still',absolutePath:'C:/photos/one.jpg',kind:'photo'},video={id:'clip',absolutePath:'C:/photos/one.mov',kind:'video',metadata:{duration:3}};
  expect(collapseLivePhotoCompanions([photo,video])).toEqual([photo,video]);
  await identifyLivePhoto('still','thumbnail-fingerprint');expect(collapseLivePhotoCompanions([photo,video])).toEqual([photo]);expect(collapseLivePhotoCompanions([video])).toEqual([video]);
  clearLivePhotos();expect(collapseLivePhotoCompanions([photo,video])).toEqual([photo,video]);
  const identifier='12345678-1234-1234-1234-123456789abc';expect(collapseLivePhotoCompanions([{...photo,metadata:{livePhotoIdentifier:identifier}},{...video,metadata:{...video.metadata,livePhotoIdentifier:identifier}}])).toHaveLength(1);
 }finally{vi.unstubAllGlobals();}
});
