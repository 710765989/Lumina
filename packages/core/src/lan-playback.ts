import {randomUUID} from 'node:crypto';
import {stat} from 'node:fs/promises';
import {rawMedia,type LuminaDatabase} from '@lumina/storage';

export type LanPlaybackTools={prepare:(id:string,session:string)=>Promise<{cachePath:string}>;pause:(id:string,session:string)=>unknown};
type Work={id:string;fingerprint:string;session:string;owners:Map<string,{device:string;seenAt:number}>;state:'preparing'|'ready'|'paused'|'failed';file?:string};
export class LanPlayback{
 private works=new Map<string,Work>();private stopped=new Set<string>();
 constructor(private db:LuminaDatabase,private tools:LanPlaybackTools){}
 private owner(device:string,viewer:string){return device+'/'+viewer;}
 prepare(device:string,id:string,viewer:string){
  const owner=this.owner(device,viewer);if(this.stopped.has(owner))return {state:'paused' as const,processed:0,total:0};const media=rawMedia(this.db,id);if(!media||media.kind!=='video')throw new Error('视频不可用');
  // A phone has one foreground viewer. A stale close request can release only
  // its own viewer lease, never a newly opened viewer or another phone.
  for(const row of [...this.works.values()])for(const [key,account] of row.owners)if(account.device===device&&(row.id!==id||key!==owner))this.release(row,key);
  let row=this.works.get(id);
  if(row&&row.fingerprint!==media.fingerprint){this.stop(row);row=undefined;}
  if(!row||row.state==='paused'||row.state==='failed'){
   if(row)this.stop(row);
   row={id,fingerprint:media.fingerprint,session:randomUUID(),owners:new Map(),state:'preparing'};this.works.set(id,row);const work=row;
   void Promise.resolve().then(()=>{if(!work.owners.size||this.works.get(id)!==work)throw new Error('视频准备已暂停');return this.tools.prepare(id,work.session);}).then(result=>{work.file=result.cachePath;work.state='ready';}).catch(error=>{work.state=String((error as Error).message).includes('暂停')?'paused':'failed';});
  }
  row.owners.set(owner,{device,seenAt:Date.now()});return this.status(device,id,viewer)!;
 }
 status(device:string,id:string,viewer:string){
  const row=this.works.get(id);if(!row?.owners.has(this.owner(device,viewer)))return undefined;row.owners.get(this.owner(device,viewer))!.seenAt=Date.now();
  if(!this.db.open||rawMedia(this.db,id)?.fingerprint!==row.fingerprint){this.stop(row);return undefined;}
  const task=row.state==='preparing'?this.db.prepare("SELECT processed,total FROM tasks WHERE kind='video-preview' AND json_extract(payload_json,'$.mediaId')=? AND json_extract(payload_json,'$.fingerprint')=? ORDER BY rowid DESC LIMIT 1").get(id,row.fingerprint) as {processed:number;total:number}|undefined:undefined;
  return {state:row.state,processed:Math.max(0,task?.processed??0),total:Math.max(0,task?.total??0)};
 }
 async file(device:string,id:string,viewer:string){
  const row=this.works.get(id),state=this.status(device,id,viewer);if(!row?.file||state?.state!=='ready')return undefined;
  try{const info=await stat(row.file);if(info.isFile()&&info.size>0&&row.owners.has(this.owner(device,viewer)))return row.file;}catch{/* Explicit cache cleanup may remove an otherwise complete preview. */}
  row.file=undefined;row.state='paused';return undefined;
 }
 pause(device:string,id:string,viewer:string){this.rememberStopped(this.owner(device,viewer));const row=this.works.get(id);if(row)this.release(row,this.owner(device,viewer));return {state:'paused' as const};}
 revoke(device:string){for(const row of [...this.works.values()])for(const [key,account] of row.owners)if(account.device===device)this.release(row,key);}
 revalidate(allowed:(device:string,id:string)=>boolean){for(const row of [...this.works.values()])for(const [key,device] of row.owners)if(!allowed(device.device,row.id)||row.state==='preparing'&&Date.now()-device.seenAt>15000)this.release(row,key);}
 close(){for(const row of [...this.works.values()])this.stop(row);this.stopped.clear();}
 private rememberStopped(owner:string){this.stopped.add(owner);if(this.stopped.size>512)this.stopped.delete(this.stopped.values().next().value!);}
 private release(row:Work,key:string){if(!row.owners.delete(key))return;this.rememberStopped(key);if(!row.owners.size)this.stop(row);}
 private stop(row:Work){row.owners.clear();if(this.works.get(row.id)===row)this.works.delete(row.id);if(row.state==='preparing'){try{void Promise.resolve(this.tools.pause(row.id,row.session)).catch(()=>{});}catch{/* Shutdown can race the core closing its database. */}}}
}
