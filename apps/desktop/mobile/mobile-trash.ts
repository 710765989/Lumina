import {useEffect,useRef,useState} from 'react';
import type {MobileApi} from './TransferPanel';

export type TrashResult={status:string;completed?:string[]};
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
function requestId(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]!&15)|64;bytes[8]=(bytes[8]!&63)|128;
 const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
// All submit attempts carry the same ID. Once accepted, retries only query
// status. The PC owns the actual file retries independently of this page.
export async function trashRequest(api:MobileApi,ids:string[],signal:AbortSignal,sleep=wait){
 async function send(data:unknown){
  const body=JSON.stringify(data);
  for(let retry=0;;retry++){
   if(signal.aborted)throw new DOMException('Aborted','AbortError');
   try{return await api('/api/edit',{method:'POST',headers:{'Content-Type':'application/json'},body,signal});}
   catch(error){
    const status=(error as {status?:number}).status;
    if(signal.aborted||retry>=3||(status&&status<500&&status!==408&&status!==429))throw error;
    await sleep(400*2**retry);
   }
  }
 }
 const result=await send({type:'jobs.start',kind:'delete',confirm:true,deleteMode:'software',mediaIds:ids,requestId:requestId()});
 for(let poll=0;;poll++){
  if(poll)await sleep(Math.min(3000,300*poll));
  const task=await send({type:'batch.status',id:result.id}) as TrashResult;
  if(task.status!=='running'&&task.status!=='queued')return task;
 }
}

export function useMobileTrash(api:MobileApi,session:object|null,settle:(ids:string[],result:TrashResult)=>void){
 const [pending,setPending]=useState(new Set<string>());
 const locked=useRef(new Set<string>()),lifetime=useRef(new AbortController());
 const latest=useRef(settle);latest.current=settle;
 useEffect(()=>{
  const owner=new AbortController();lifetime.current=owner;
  locked.current.clear();setPending(new Set());
  return()=>owner.abort();
 },[session]);
 function start(ids:string[],pairs:Map<string,string>){
  if(!session||!ids.length)return false;
  const all=[...new Set(ids.flatMap(id=>pairs.has(id)?[id,pairs.get(id)!]:[id]))];
  if(all.some(id=>locked.current.has(id)))return false;
  const signal=lifetime.current.signal;
  for(const id of all)locked.current.add(id);
  setPending(new Set(locked.current));
  void trashRequest(api,ids,signal).catch((error):TrashResult=>{
   const status=(error as {status?:number}).status;
   return {status:status===401?'expired':status===429?'busy':'unconfirmed'};
  }).then(result=>{
   if(signal.aborted)return;
   for(const id of all)locked.current.delete(id);
   latest.current(all,result);
   setPending(new Set(locked.current));
  });
  return true;
 }
 return {pending,start};
}
