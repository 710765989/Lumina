import {createHash,randomUUID} from 'node:crypto';
import {mkdir,stat,rename,unlink} from 'node:fs/promises';
import path from 'node:path';
import {rawMedia,type LuminaDatabase} from '@lumina/storage';
import {type Watermark} from '@lumina/contracts';
import {watermarkedPhoto,watermarkedVideo} from './watermark.js';
import {registerMediaCache} from './media-cache-cleanup.js';
import {rememberCache} from './cache-inventory.js';
type Kind='thumbnail'|'preview-full'|'video'|'original';
export class ShareRenders{
 private flights=new Map<string,{abort:AbortController;work:Promise<void>;taskId:string;id:string;target:string}>();private closed=false;private paused=new Set<string>();
 constructor(private db:LuminaDatabase,private root:()=>string|undefined,private thumbnail:(id:string)=>Promise<string>,private notify:()=>void){}
 close(){this.closed=true;for(const work of this.flights.values())work.abort.abort();}
 busy(name:string){return [...this.flights.values()].some(item=>path.basename(item.target)===name);}
 active(taskId:string){return [...this.flights.values()].some(item=>item.taskId===taskId);}
 async pauseMedia(id?:string){const active=[...this.flights.values()].filter(item=>!id||item.id===id);for(const item of active)item.abort.abort();await Promise.all(active.map(item=>item.work));}
 control(taskId:string,action:string){
  const row=this.db.prepare("SELECT payload_json AS payload FROM tasks WHERE id=? AND kind='share-preview'").get(taskId) as {payload:string}|undefined;
  if(!row)throw Error('分享任务不存在');
  const payload=JSON.parse(row.payload),key=payload.renderKey,stop=['pause','cancel'].includes(action);
  if(stop){this.paused.add(key);this.flights.get(key)?.abort.abort();}else this.paused.delete(key);
  this.db.prepare("UPDATE tasks SET status=?,error_message=NULL,payload_json=json_set(payload_json,'$.userPaused',?) WHERE id=?").run(action==='cancel'?'cancelled':action==='pause'?'paused':'queued',stop?1:0,taskId);
  this.notify();
  if(!stop){const active=this.flights.get(key);void (async()=>{await active?.work;await this.prepare(payload.mediaId,payload.kind,payload.watermark);})().catch(()=>{});}
  return {ok:true};
 }
 async prepare(id:string,kind:Kind,watermark:Watermark){
  if(this.closed)throw Error('分享服务已关闭');const media=rawMedia(this.db,id),root=this.root();if(!media||!root)throw Error('分享媒体或缓存目录不可用');
  const video=media.kind==='video'&&kind!=='thumbnail',size=kind==='thumbnail'?640:kind==='original'?0:2048,key=createHash('sha256').update(JSON.stringify(['watermark-v1',id,media.fingerprint,watermark,video,size])).digest('hex'),target=path.join(root,`${video?'playback':'preview'}-${key}.${video?'mp4':'png'}`);
  const valid=()=>this.db.open&&!this.closed&&rawMedia(this.db,id)?.fingerprint===media.fingerprint&&!this.db.prepare('SELECT 1 FROM vault_items WHERE source_media_id=?').get(id);
  try{if((await stat(target)).size>0&&valid())return {state:'ready' as const,cachePath:target};}catch{}
  if(this.flights.has(key))return {state:'preparing' as const};
  if(this.paused.has(key))return {state:'paused' as const};
  const old=this.db.prepare("SELECT id,status,json_extract(payload_json,'$.userPaused') AS userPaused FROM tasks WHERE kind='share-preview' AND json_extract(payload_json,'$.renderKey')=? ORDER BY rowid DESC LIMIT 1").get(key) as {id:string;status:string;userPaused:number}|undefined;
  if(old?.status==='failed')return {state:'failed' as const};
  if(old&&(old.status==='cancelled'||old.status==='paused'&&old.userPaused))return {state:'paused' as const};
  // Let status polling retry without queuing unbounded decoders or failing a grid.
  if(this.flights.size>=2)return {state:'preparing' as const};
  const taskId=old?.id??randomUUID(),abort=new AbortController();
  if(old)this.db.prepare("UPDATE tasks SET status='running',error_message=NULL WHERE id=?").run(taskId);
  else this.db.prepare("INSERT INTO tasks(id,kind,status,total,payload_json) VALUES(?,'share-preview','running',1,?)").run(taskId,JSON.stringify({renderKey:key,mediaId:id,kind,watermark,info:{action:'准备水印分享'}}));
  registerMediaCache(this.db,id,target);
  const work=(async()=>{const temporary=target+'.'+randomUUID()+'.tmp';try{
   await mkdir(root,{recursive:true});abort.signal.throwIfAborted();
   if(!valid())throw Error('分享媒体已变化');
   if(video)await watermarkedVideo(media.absolutePath,temporary,watermark,abort.signal);
   else await watermarkedPhoto(kind==='thumbnail'?await this.thumbnail(id):media.absolutePath,temporary,watermark,size||undefined,abort.signal,true);
   abort.signal.throwIfAborted();if(!valid())throw Error('分享媒体已变化');await rename(temporary,target);registerMediaCache(this.db,id,target);await rememberCache(this.db,root,target);
   this.db.prepare("UPDATE tasks SET status='completed',processed=1 WHERE id=?").run(taskId);
  }catch{if(this.db.open)this.db.prepare("UPDATE tasks SET status=?,error_message=? WHERE id=? AND status NOT IN('cancelled')").run(abort.signal.aborted?'paused':'failed',abort.signal.aborted?'水印分享准备已暂停':'无法生成水印副本，请在电脑任务列表重试',taskId);}finally{await unlink(temporary).catch(()=>{});this.flights.delete(key);if(this.db.open)this.notify();}})();
  this.flights.set(key,{abort,work,taskId,id,target});this.notify();return {state:'preparing' as const};
 }
}

