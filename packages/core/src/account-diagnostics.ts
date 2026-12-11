import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {user4DiagnosticCommands,type User4DiagnosticEvent,type User4DiagnosticPhase} from '@lumina/contracts';
type Sink=(event:User4DiagnosticEvent)=>void;
type Trace={trace:string;command:User4DiagnosticEvent['command'];sink:Sink};
const context=new AsyncLocalStorage<Trace|undefined>();
function emit(event:User4DiagnosticEvent){try{context.getStore()?.sink(event);}catch{/* Diagnostics cannot change application results. */}}
export function diagnosticErrorCode(error:unknown):User4DiagnosticEvent['error']{
 const text=error instanceof Error?error.message:String(error);
 if(/no such table/iu.test(text))return 'sql-missing-table';if(/no such function/iu.test(text))return 'sql-missing-function';if(/circular|recursion|recursive/iu.test(text))return 'sql-recursion';if(/ambiguous/iu.test(text))return 'sql-ambiguous';if(/database.*locked|SQLITE_BUSY/iu.test(text))return 'database-locked';if(/database.*closed|connection.*closed|not open/iu.test(text))return 'database-closed';if(/readonly|read-only/iu.test(text))return 'read-only';if(/账号或权限已变化|请先登录|登录状态已变化/u.test(text))return 'session-changed';if(/不可访问|权限|仅管理员/u.test(text))return 'permission-denied';if(/ENOENT|不存在|not found/iu.test(text))return 'file-missing';if(/decode|decoding|解码|无法识别/iu.test(text))return 'decode-failed';return 'other';
}
function summary(result:unknown):Partial<Pick<User4DiagnosticEvent,'count'|'covers'|'cached'>>{
 if(Array.isArray(result))return {count:result.length,...(result.length&&result.every(item=>item&&typeof item==='object'&&'coverMode' in item)?{covers:result.filter(item=>item.cover).length}:{})};
 if(result&&typeof result==='object'&&'cached' in result&&typeof result.cached==='boolean')return {cached:result.cached};return {};
}
// No command arguments, SQL, media IDs, paths, tag/album names or raw errors
// enter this context. Only an authenticated user4 command can start a trace.
export function traceUser4<T>(username:string|undefined,command:unknown,sink:Sink|undefined,work:()=>Promise<T>):Promise<T>{
 if(username!=='user4'||!sink||!user4DiagnosticCommands.includes(command as any))return context.run(undefined,work);
 return context.run({trace:randomUUID(),command:command as Trace['command'],sink},()=>diagnosticAsync('command',work,true));
}
export function diagnosticStep<T>(phase:User4DiagnosticPhase,work:()=>T):T{
 const trace=context.getStore();if(!trace)return work();const {sink,...identity}=trace,began=performance.now();emit({account:'user4',...identity,phase,state:'start',elapsedMs:0});
 try{const value=work();const {sink,...identity}=trace;emit({account:'user4',...identity,phase,state:'done',elapsedMs:Math.round((performance.now()-began)*10)/10});return value;}
 catch(error){const {sink,...identity}=trace;emit({account:'user4',...identity,phase,state:'error',elapsedMs:Math.round((performance.now()-began)*10)/10,error:diagnosticErrorCode(error)});throw error;}
}
export async function diagnosticAsync<T>(phase:User4DiagnosticPhase,work:()=>Promise<T>,includeSummary=false):Promise<T>{
 const trace=context.getStore();if(!trace)return work();const {sink,...identity}=trace,began=performance.now();emit({account:'user4',...identity,phase,state:'start',elapsedMs:0});
 try{const value=await work();emit({account:'user4',...identity,phase,state:'done',elapsedMs:Math.round((performance.now()-began)*10)/10,...includeSummary?summary(value):{}});return value;}
 catch(error){emit({account:'user4',...identity,phase,state:'error',elapsedMs:Math.round((performance.now()-began)*10)/10,error:diagnosticErrorCode(error)});throw error;}
}
