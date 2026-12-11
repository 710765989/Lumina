import {desktopVisible} from './window-activity';
import {t} from './i18n';
import {backgroundTaskProgress,queuedTaskNotice,type TaskNotice} from './background-task-progress';
import {createBackgroundTaskDiscovery,type TaskSnapshot} from './background-task-discovery';
import {ActionButton} from './ActionControls';
import {useEffect,useRef,useState} from 'react';

type Started={id:string;kind:string;began:number};
const completedActions=new Map<string,()=>void>();
export function announceBackgroundTask(id:string,kind:string){window.dispatchEvent(new CustomEvent('lumina-job-started',{detail:{id,kind,began:Date.now()}}));}
export async function startBackgroundJob(request:{type:'jobs.start';kind:string;[key:string]:unknown},onCompleted?:()=>void){
  // Capacity is checked atomically where the persisted task is created. A
  // client-side tasks.activity count would include automatic thumbnails and
  // race two simultaneous submissions.
  const job=await window.lumina.command(request);
  if(onCompleted)completedActions.set(job.id,onCompleted);
  announceBackgroundTask(job.id,request.kind);
  return job;
}
export function BackgroundTaskNotice({onOpen,snapshots,ready}:{onOpen:(id:string)=>void;snapshots:TaskSnapshot[];ready:boolean}){
  const [notices,setNotices]=useState<TaskNotice[]>([]);const tasks=useRef(new Map<string,Started>());
  const [discovery]=useState(()=>createBackgroundTaskDiscovery()),tracked=useRef(new Set<string>());
  useEffect(()=>{
    let disposed=false,running=false;const expires=new Map<string,number>();
    const publish=(value:TaskNotice)=>{if(disposed)return;setNotices(current=>{
      const before=current.find(row=>row.id===value.id);if(before?.text===value.text&&before.status===value.status)return current;
      return before?current.map(row=>row.id===value.id?value:row):[...current,value].slice(-12);
    });window.dispatchEvent(new CustomEvent('lumina-job-notice',{detail:value}));};
    const poll=async()=>{
      if(running||!desktopVisible())return;running=true;
      try{
        const expired=[...expires].filter(([,until])=>until<=Date.now()).map(([id])=>id);
        if(expired.length){for(const id of expired)expires.delete(id);if(!disposed)setNotices(current=>current.filter(row=>!expired.includes(row.id)));}
        for(const task of [...tasks.current.values()]){
          try{const job=await window.lumina.command({type:'jobs.result',id:task.id,limit:1});if(disposed)return;
            publish(backgroundTaskProgress(job,task.kind));
            if(!job.active&&['completed','failed','cancelled','paused'].includes(job.status)){
              tasks.current.delete(task.id);expires.set(task.id,Date.now()+(job.status==='failed'?8000:4000));
              if(task.kind==='cache-cleanup')window.dispatchEvent(new CustomEvent('lumina-cache-cleared'));
              const action=completedActions.get(task.id);completedActions.delete(task.id);if(job.status==='completed')action?.();
            }
          }catch{/* Persisted tasks remain available; retry on the next tick. */}
        }
      }finally{running=false;}
    };
    const started=(event:Event)=>{const task=(event as CustomEvent<Started>).detail;if(tasks.current.has(task.id))return;tracked.current.add(task.id);if(tracked.current.size>300)tracked.current.delete(tracked.current.values().next().value!);expires.delete(task.id);tasks.current.set(task.id,task);publish(queuedTaskNotice(task.id,task.kind));void poll();};
    window.addEventListener('lumina-job-started',started);const timer=window.setInterval(()=>void poll(),700);
    return()=>{disposed=true;window.removeEventListener('lumina-job-started',started);window.clearInterval(timer);};
  },[]);
  useEffect(()=>{for(const task of discovery.observe(snapshots,ready)){if(tracked.current.has(task.id)&&!['running','queued'].includes(task.status))continue;announceBackgroundTask(task.id,task.kind);}},[discovery,snapshots,ready]);
  if(!notices.length)return null;
  const active=notices.filter(row=>(row.status==='running'||row.status==='paused')&&!['thumbnail','video-preview'].includes(tasks.current.get(row.id)?.kind??'')).length;
  return <div className="background-task-notice background-task-queue" data-queue-count={active} role="status" aria-live="polite"><strong title={t('最多可排队 {0} 项手动任务',[3])}>{active?t('后台任务 · {0} 项',[active]):t('任务结果')}</strong>{notices.map(notice=><div className={`background-queue-row task-${notice.status}`} data-task-id={notice.id} key={notice.id}><span>{notice.text}</span><ActionButton className="ghost" onClick={()=>onOpen(notice.id)}>{notice.status==='running'||notice.status==='paused'?t('查看进度'):t('查看结果')}</ActionButton>{notice.status!=='running'&&<ActionButton className="task-notice-close" aria-label={t('关闭任务提示')} onClick={()=>setNotices(current=>current.filter(row=>row.id!==notice.id))}>×</ActionButton>}</div>)}</div>;
}
