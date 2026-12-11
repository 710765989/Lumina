export type TaskSnapshot={id:string;kind:string;status:string;createdAt?:string;payloadJson?:string|null};
const active=(status:string)=>['running','queued'].includes(status);
function automatic(task:TaskSnapshot){let payload:any={};try{payload=JSON.parse(task.payloadJson??'{}');}catch{}return Boolean(payload.options?.syncOnly)||task.kind==='thumbnail'||task.kind==='scan'&&Boolean(payload.incremental);}
// Reuse the task snapshots the app already reads. This also covers tasks whose
// caller forgot to announce them, without another timer or another IPC query.
export function createBackgroundTaskDiscovery(began=Date.now()){
 let initialized=false;const known=new Map<string,string>(),earliest=Math.floor(began/1000)*1000;
 return {observe(tasks:TaskSnapshot[],ready:boolean){if(!ready)return [];const first=!initialized;initialized=true;const found:TaskSnapshot[]=[];
  for(const task of tasks){if(automatic(task))continue;const previous=known.get(task.id);known.set(task.id,task.status);
   const value=task.createdAt??'',created=Date.parse(/[TZ]/u.test(value)?value:value.replace(' ','T')+'Z');
   if(active(task.status)?previous!==task.status&&(!previous||!active(previous)):!first&&!previous&&created>=earliest)found.push(task);
  }
  return found;
 }};
}
