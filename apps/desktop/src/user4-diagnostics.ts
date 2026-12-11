import {appendFile,mkdir,rename,stat} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {user4DiagnosticEventSchema,user4DiagnosticCommands,type User4DiagnosticEvent} from '@lumina/contracts';
const maxBytes=2*1024*1024;
export class User4Diagnostics{
 private buffer:object[]=[];private timer?:ReturnType<typeof setTimeout>;private heartbeat?:ReturnType<typeof setInterval>;private queue:Promise<void>=Promise.resolve();private size?:number;
 private pending=new Map<string,{event:User4DiagnosticEvent;began:number;phase:User4DiagnosticEvent['phase']}>();
 constructor(readonly file:string,private version:string){}
 accept(input:unknown){
  const parsed=user4DiagnosticEventSchema.safeParse(input);if(!parsed.success)return;const event=parsed.data;
  if(event.state==='start'&&event.phase==='command'){
   if(this.pending.size<128)this.pending.set(event.trace,{event,began:performance.now(),phase:event.phase});
   if(!this.heartbeat){this.heartbeat=setInterval(()=>{for(const [trace,item] of this.pending){const elapsedMs=Math.round(performance.now()-item.began);if(elapsedMs>=1000)this.write({...item.event,phase:item.phase,state:'waiting',elapsedMs:Math.min(86400000,elapsedMs)});if(elapsedMs>300000)this.pending.delete(trace);}this.stopIdleHeartbeat();},2000);this.heartbeat.unref();}
  }else{const item=this.pending.get(event.trace);if(item&&event.state==='start')item.phase=event.phase;}
  if(event.phase==='command'&&(event.state==='done'||event.state==='error')){this.pending.delete(event.trace);this.stopIdleHeartbeat();}
  this.write(event);
 }
 private stopIdleHeartbeat(){if(!this.pending.size&&this.heartbeat){clearInterval(this.heartbeat);this.heartbeat=undefined;}}
 private write(event:User4DiagnosticEvent){
  if(this.buffer.length>=2048)return;this.buffer.push({at:new Date().toISOString(),version:this.version,...event});
  if(!this.timer){this.timer=setTimeout(()=>{this.timer=undefined;void this.flush();},100);this.timer.unref();}
 }
 async measure<T>(enabled:boolean,command:unknown,work:()=>Promise<T>,phase:User4DiagnosticEvent['phase']='main-response'):Promise<T>{
  if(!enabled||!user4DiagnosticCommands.includes(command as any))return work();
  const event:User4DiagnosticEvent={account:'user4',trace:randomUUID(),command:command as User4DiagnosticEvent['command'],phase,state:'start',elapsedMs:0},began=performance.now();this.accept(event);
  try{const result=await work();this.accept({...event,state:'done',elapsedMs:Math.min(86400000,Math.round(performance.now()-began))});return result;}
  catch(error){this.accept({...event,state:'error',elapsedMs:Math.min(86400000,Math.round(performance.now()-began)),error:'other'});throw error;}
 }
 flush(){
  if(this.timer){clearTimeout(this.timer);this.timer=undefined;}const rows=this.buffer.splice(0);if(!rows.length)return this.queue;
  const text=rows.map(row=>JSON.stringify(row)).join('\n')+'\n';
  this.queue=this.queue.then(async()=>{await mkdir(path.dirname(this.file),{recursive:true});this.size??=await stat(this.file).then(info=>info.size,()=>0);
   if(this.size+Buffer.byteLength(text)>maxBytes){await rename(this.file,this.file+'.previous').catch(error=>{if(error.code!=='ENOENT')throw error;});this.size=0;}
   await appendFile(this.file,text,{mode:0o600});this.size+=Buffer.byteLength(text);
  }).catch(()=>{/* Diagnostics never block commands or expose filesystem errors. */});return this.queue;
 }
 close(){if(this.timer)clearTimeout(this.timer);if(this.heartbeat)clearInterval(this.heartbeat);this.timer=undefined;this.heartbeat=undefined;this.pending.clear();return this.flush();}
}
