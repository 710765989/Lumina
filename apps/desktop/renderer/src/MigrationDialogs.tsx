import {useEffect,useId,useState,type ReactNode} from 'react';
import {ActionButton} from './ActionControls';
import {LibraryConfirmDialog} from './LibraryDialogs';
import {cacheMoveProgress,type CacheMoveJob} from './cache-move-progress';
import {t,translateMessage} from './i18n';
import {bytesText} from './media-types';
import {userErrorMessage} from './user-error';
import {useDesktopVisible} from './window-activity';
import {useModalEscape} from './useModalEscape';

export type MigrationPlan={token:string;source:string;target:string;bytes:number};

export function MigrationPath({label,path,children,multiline=false}:{label:string;path:string;children?:ReactNode;multiline?:boolean}){
 const id=useId();
 return <div className="import-path-label">
  <label htmlFor={id}>{label}</label>
  <div className="import-path-row">
   {multiline?<textarea id={id} className="migration-path-full" rows={2} readOnly value={path} title={path}/>
    :<input id={id} readOnly value={path} title={path}/>}
   {children}
  </div>
 </div>;
}

export function MigrationConfirm({title,plan,description,confirmLabel,children,onClose,onConfirm}:{
 title:string;plan:MigrationPlan;description:string;confirmLabel:string;children?:ReactNode;
 onClose:()=>void;onConfirm:()=>Promise<void>;
}){
 return <LibraryConfirmDialog title={title} description={description} confirmLabel={confirmLabel} onClose={onClose} onConfirm={onConfirm}>
  <MigrationPath label={t('原目录或文件')} path={plan.source} multiline/>
  <MigrationPath label={t('目标目录或文件')} path={plan.target} multiline/>
  <p className="dialog-hint">{t('预计移动大小')} · {bytesText(plan.bytes)}</p>
  {children}
 </LibraryConfirmDialog>;
}

type MigrationJob=CacheMoveJob&{
 id:string;error?:string;info?:{phase?:string;committed?:boolean;currentPercent?:number};
};

export function useMigrationJob(id:string|null){
 const visible=useDesktopVisible();
 const [revision,setRevision]=useState(0);
 const [job,setJob]=useState<MigrationJob|null>(null),[error,setError]=useState('');
 useEffect(()=>{
  if(!id||!visible)return;
  let closed=false,timer:number|undefined;
  async function poll(){
   try{
    const next:MigrationJob=await window.lumina.command({type:'jobs.result',id,limit:1});
    if(closed)return;
    setJob(next);setError('');
    if(!next.active&&!['queued','running'].includes(next.status))return;
   }catch(reason){if(!closed)setError(userErrorMessage(reason));}
   if(!closed)timer=window.setTimeout(poll,450);
  }
  void poll();
  return()=>{closed=true;window.clearTimeout(timer);};
 },[id,visible,revision]);
 return {job:job?.id===id?job:null,error,reload:()=>setRevision(value=>value+1)};
}

export function CacheProgressGroups({groups}:{groups:NonNullable<ReturnType<typeof cacheMoveProgress>['groups']>}){
 return <>{(['photo','video'] as const).map(group=>{
  const {processed,total}=groups[group];
  const label=group==='photo'?t('图片'):t('视频');
  return <div className="migration-group" key={group}>
   <div><strong>{label}</strong><span>{processed} / {total}</span></div>
   <progress aria-label={label} value={processed} max={Math.max(1,total)}/>
  </div>;
 })}</>;
}

export function MigrationProgress({kind,job,error,onClose,onControl}:{
 kind:'cache'|'vault';job:MigrationJob|null;error:string;onClose:()=>void;
 onControl:(action:'pause'|'cancel'|'resume'|'retry')=>Promise<void>;
}){
 const [busy,setBusy]=useState(false),[controlError,setControlError]=useState('');
 const ref=useModalEscape<HTMLElement>(onClose,busy);
 const cache=kind==='cache';
 const title=cache?t('媒体缓存迁移进度'):t('保险库迁移进度');
 const active=!job||Boolean(job.active)||['queued','running'].includes(job.status);
 const completed=job?.status==='completed'&&!active;
 const committed=cache?job&&cacheMoveProgress(job).committed:job?.info?.committed;
 const cacheProgress=cache&&job?cacheMoveProgress(job):null;
 const percent=cacheProgress?.percent??(completed?100:Math.min(99,Math.floor((job?.processed??0)*100/Math.max(1,job?.total??0))));
 const phase=job?.phase??job?.info?.phase;
 let text=cacheProgress?.text??(phase?translateMessage(phase):t('正在读取…'));
 if(!active&&job){
  if(completed)text=cache?t('缓存迁移完成'):t('保险库目录已迁移。');
  else if(job.status==='paused')text=t('迁移已暂停');
  else if(job.status==='failed')text=committed?t('目录已切换，旧文件清理未完成。'):t('迁移未完成，仍使用原目录。');
  else if(job.status==='cancelled')text=t('已取消迁移，继续使用原目录。');
 }
 const warning=cache
  ?t('切换前中断会继续使用原缓存目录。重选同一目标时，可复用校验通过的副本。切换后中断会在下次启动时继续清理旧缓存。')
  :t('切换前中断会保留原保险库。重新打开后可继续迁移；切换后可继续清理旧目录。');
 async function control(action:'pause'|'cancel'|'resume'|'retry'){
  setBusy(true);setControlError('');
  try{await onControl(action);}catch(reason){setControlError(userErrorMessage(reason));}
  finally{setBusy(false);}
 }
 return <div className="dialog-backdrop"><section ref={ref} className="tag-dialog migration-progress-dialog" role="dialog" aria-modal="true" aria-label={title}>
  <div className="dialog-head"><strong>{title}</strong></div>
  <div className="library-fields">
   <p role="status">{text}</p>
   {active&&phase&&cacheProgress&&(!cacheProgress.groups||phase==='清理上次迁移残留')&&<p className="dialog-hint">{translateMessage(phase)}</p>}
   <progress aria-label={t('迁移总进度')} value={percent} max={100}/>
   {cacheProgress?.groups&&<CacheProgressGroups groups={cacheProgress.groups}/>}
   {active&&<p className="migration-warning"><strong>{t('迁移期间请勿退出 Lumina 或断开磁盘。')}</strong><span>{warning}</span></p>}
   {(job?.error&&!active||controlError||error)&&<p role="alert" className="form-error">{controlError||error||userErrorMessage(job?.error)}</p>}
  </div>
  <div className="dialog-footer library-dialog-actions">
   {job?.active&&!committed&&<ActionButton className="ghost" disabled={busy} onClick={()=>control('cancel')}>{t('取消迁移')}</ActionButton>}
   {!cache&&job?.active&&<ActionButton className="ghost" disabled={busy} onClick={()=>control('pause')}>{t('暂停')}</ActionButton>}
   {!cache&&!active&&job?.status==='paused'&&<ActionButton className="ghost" disabled={busy} onClick={()=>control('resume')}>{t('继续迁移')}</ActionButton>}
   {!cache&&!active&&job?.status==='failed'&&<ActionButton className="ghost" disabled={busy} onClick={()=>control('retry')}>{t('继续迁移')}</ActionButton>}
   {!cache&&!active&&['paused','failed'].includes(job?.status??'')&&!committed&&<ActionButton className="ghost" disabled={busy} onClick={()=>control('cancel')}>{t('取消迁移')}</ActionButton>}
   <ActionButton autoFocus className="primary" disabled={busy} onClick={onClose}>{active?t('后台运行'):t('关闭')}</ActionButton>
  </div>
 </section></div>;
}
