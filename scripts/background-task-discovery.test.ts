import {expect,it} from 'vitest';
import {createBackgroundTaskDiscovery} from '../apps/desktop/renderer/src/background-task-discovery';
const began=Date.parse('2026-10-26T00:00:00Z'),task=(id:string,kind:string,status='running')=>({id,kind,status,createdAt:'2026-10-26 00:00:01'});
it('discovers all user task kinds from existing snapshots without needing caller announcements',()=>{
 const observer=createBackgroundTaskDiscovery(began);expect(observer.observe([],false)).toEqual([]);observer.observe([],true);
 for(const kind of ['scan','duplicates','similar','geo','tags','delete','restore','purge','visibility','export','import','cache-move','cache-cleanup','directory-rules','video-preview','vault']){const item=task(kind,kind);expect(observer.observe([item],true)).toEqual([item]);expect(observer.observe([item],true)).toEqual([]);}
});
it('does not replay completed history at startup or when older records reenter a page',()=>{
 const observer=createBackgroundTaskDiscovery(began),old={...task('old','tags','completed'),createdAt:'2025-01-01 00:00:00'};expect(observer.observe([old],true)).toEqual([]);expect(observer.observe([{...old,id:'another-old'}],true)).toEqual([]);const fast=task('fast','vault','completed');expect(observer.observe([fast],true)).toEqual([fast]);expect(observer.observe([fast],true)).toEqual([]);
});
it('detects resuming and retrying the same id while ignoring progress-only snapshots',()=>{
 const observer=createBackgroundTaskDiscovery(began),item=task('same','tags','paused');expect(observer.observe([item],true)).toEqual([]);expect(observer.observe([{...item,status:'running'}],true)).toHaveLength(1);expect(observer.observe([{...item,status:'running'}],true)).toEqual([]);expect(observer.observe([{...item,status:'failed'}],true)).toEqual([]);expect(observer.observe([{...item,status:'queued'}],true)).toHaveLength(1);
});
it('keeps automatic thumbnail loads and filesystem watcher updates quiet; explicit retries use the normal start event',()=>{
 const observer=createBackgroundTaskDiscovery(began);observer.observe([],true);expect(observer.observe([task('auto-thumb','thumbnail'),{...task('watcher','scan'),payloadJson:JSON.stringify({incremental:true})}],true)).toEqual([]);expect(observer.observe([task('manual-scan','scan')],true)).toHaveLength(1);
});
