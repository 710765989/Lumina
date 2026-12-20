import {recordConnection} from './connection-timings';
type Listener={ready:(url:string)=>void;error:()=>void};
type Entry={key:string;etag:string;url:string;bytes:number;thumbnailRevision:number;listeners:Set<Listener>;pending?:Promise<void>;abort?:AbortController;restart?:boolean;retired:{url:string;bytes:number}[]};
// Encoded image bytes live only in this tab. Reopening an idle image rechecks
// authorization with If-None-Match, without retransmitting an unchanged body.
export class ImageResources{
 private entries=new Map<string,Entry>();private active=0;private waiting:{priority:number;run:()=>void}[]=[];private generation=0;private thumbnailRevision=0;
 constructor(private limit=48*1024*1024,private count=160,private fetcher:typeof fetch=(...args)=>fetch(...args),private expired:()=>void=()=>{}){}
 acquire(key:string,listener:Listener,reuseThumbnail=false){
  let entry=this.entries.get(key);if(!entry){entry={key,etag:'',url:'',bytes:0,thumbnailRevision:-1,listeners:new Set(),retired:[]};this.entries.set(key,entry);}
  const alreadyVisible=entry.listeners.size>0;entry.listeners.add(listener);this.entries.delete(key);this.entries.set(key,entry);
  if(entry.url&&!entry.pending&&(alreadyVisible||reuseThumbnail&&entry.thumbnailRevision===this.thumbnailRevision))listener.ready(entry.url);
  else{
   const current=entry;if(current.pending&&current.abort?.signal.aborted)current.restart=true;
   if(!current.pending)current.pending=(async()=>{do{current.restart=false;await this.load(current);}while(current.restart&&current.listeners.size&&this.entries.get(key)===current);})().finally(()=>{current.pending=undefined;this.prune();});
   void current.pending.then(()=>{if(this.entries.get(key)===current&&current.listeners.has(listener)){if(current.url)listener.ready(current.url);else listener.error();}});
  }
  return()=>{entry!.listeners.delete(listener);if(!entry!.listeners.size){for(const old of entry!.retired)URL.revokeObjectURL(old.url);entry!.retired=[];if(entry!.pending)entry!.abort?.abort();}this.prune();};
 }
 private async load(entry:Entry){
  const generation=this.generation,thumbnailRevision=this.thumbnailRevision,priority=entry.key.endsWith('/thumbnail')?0:10;
  await new Promise<void>(resolve=>{this.waiting.push({priority,run:()=>{this.active++;resolve();}});this.pump();});
  if(generation!==this.generation||!entry.listeners.size){this.active--;this.pump();return;}
  const abort=new AbortController();entry.abort=abort;const timer=setTimeout(()=>abort.abort(),30000);
  try{
   const started=performance.now();let received=0;const response=await this.fetcher(entry.key,{credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:entry.etag&&entry.url?{'If-None-Match':entry.etag}:{}});
   if(response.status===401){this.expired();throw Error('Session expired');}
   if(response.status!==304){
    if(!response.ok)throw Error('Image unavailable');const blob=await response.blob();if(!blob.size)throw Error('Empty image');received=blob.size;
    if(generation!==this.generation)return;
    if(entry.url)entry.retired.push({url:entry.url,bytes:entry.bytes});
    entry.url=URL.createObjectURL(blob);entry.bytes=blob.size;entry.etag=response.headers.get('ETag')??'';
   }
   if(!entry.url)throw Error('Image unavailable');
   if(entry.key.endsWith('/thumbnail'))entry.thumbnailRevision=thumbnailRevision;
   recordConnection(entry.key,response,started,received);
  }catch(error){
   if(generation===this.generation&&!(abort.signal.aborted&&entry.restart)){if(entry.url){URL.revokeObjectURL(entry.url);entry.url='';entry.bytes=0;entry.etag='';}}
  }finally{clearTimeout(timer);entry.abort=undefined;this.active--;this.pump();}
 }
 private pump(){this.waiting.sort((a,b)=>b.priority-a.priority);while(this.active<4&&this.waiting.length)this.waiting.shift()!.run();}
 private prune(){let bytes=[...this.entries.values()].reduce((sum,e)=>sum+e.bytes+e.retired.reduce((n,row)=>n+row.bytes,0),0);for(const [key,e] of this.entries){if(bytes<=this.limit&&this.entries.size<=this.count)break;if(e.listeners.size||e.pending)continue;bytes-=e.bytes;URL.revokeObjectURL(e.url);for(const old of e.retired)URL.revokeObjectURL(old.url);this.entries.delete(key);}}
 invalidateThumbnails(){this.thumbnailRevision++;}
 clear(){this.generation++;for(const e of this.entries.values()){e.abort?.abort();if(e.url)URL.revokeObjectURL(e.url);for(const old of e.retired)URL.revokeObjectURL(old.url);}this.entries.clear();}
}
export const mobileImages=new ImageResources(undefined,undefined,undefined,()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('lumina-mobile-session-expired'));});
