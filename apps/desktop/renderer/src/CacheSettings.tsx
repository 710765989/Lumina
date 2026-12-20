import {useEffect,useRef,useState} from 'react';
import {ActionButton} from './ActionControls';
import {announceBackgroundTask} from './BackgroundTaskNotice';
import {cacheMoveProgress} from './cache-move-progress';
import {MigrationConfirm,MigrationPath,MigrationProgress,useMigrationJob,type MigrationPlan} from './MigrationDialogs';
import {StoragePanel} from './StoragePanel';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
import {useModalEscape} from './useModalEscape';
import {useDesktopVisible} from './window-activity';

type Settings={directory:string;moving:boolean;taskId:string|null;retryDirectory:string|null};
type Plan=MigrationPlan&{count:number;skipped:number};
type Check={id:string;source:string;target:string};
type CheckProgress={phase:'target'|'scan';checked:number;photos:number;videos:number;skipped:number;directory:string};

function CacheCheckDialog({check,error,onCancel}:{check:Check;error:string;onCancel:()=>void}){
 const title=t('移动媒体缓存');
 const ref=useModalEscape<HTMLElement>(onCancel);
 const visible=useDesktopVisible();
 const [progress,setProgress]=useState<CheckProgress|null>(null);
 useEffect(()=>{
  if(!visible||error)return;
  let stopped=false,timer:number|undefined;
  async function poll(){
   try{
    const value:CheckProgress|null=await window.lumina.command({type:'cache.movePreviewStatus',requestId:check.id});
    if(value&&!stopped)setProgress(value);
   }catch{/* The preview request reports a terminal error in this dialog. */}
   if(!stopped)timer=window.setTimeout(poll,350);
  }
  void poll();
  return()=>{stopped=true;window.clearTimeout(timer);};
 },[check.id,error,visible]);
 const phase=progress?.phase==='scan'?t('正在核对媒体缓存…'):t('正在检查目标目录…');
 return <div className="dialog-backdrop"><section ref={ref} className="tag-dialog migration-progress-dialog" role="dialog" aria-modal="true" aria-label={title}>
  <div className="dialog-head"><strong>{title}</strong></div>
  <div className="library-fields">
   {error?<p role="alert" className="form-error">{error}</p>:<>
    <p>{phase}</p>
    <progress aria-label={t('缓存核对进度')}/>
    {progress?.phase==='scan'&&<>
     <p role="status">{t('已核对 {0} 个文件 · 图片 {1} · 视频 {2} · 跳过 {3}',[progress.checked,progress.photos,progress.videos,progress.skipped])}</p>
     <p className="dialog-hint" title={progress.directory}>{progress.directory}</p>
    </>}
    <p className="dialog-hint">{t('核对期间可以取消，文件会留在原处。')}</p>
   </>}
   <MigrationPath label={t('原目录或文件')} path={check.source} multiline/>
   <MigrationPath label={t('目标目录或文件')} path={check.target} multiline/>
  </div>
  <div className="dialog-footer library-dialog-actions">
   <ActionButton autoFocus className="ghost" onClick={onCancel}>{error?t('关闭'):t('取消核对')}</ActionButton>
   {!error&&<ActionButton className="ghost" disabled>{t('确认移动')}</ActionButton>}
  </div>
 </section></div>;
}

export function CacheSettings(){
 const [settings,setSettings]=useState<Settings|null>(null),[plan,setPlan]=useState<Plan|null>(null);
 const [busy,setBusy]=useState(false),[jobId,setJobId]=useState<string|null>(null),[showProgress,setShowProgress]=useState(false);
 const [error,setError]=useState('');
 const [check,setCheck]=useState<Check|null>(null),[checkError,setCheckError]=useState('');
 const activeCheck=useRef<Check|null>(null);
 const progress=useMigrationJob(jobId);
 const job=progress.job;
 const moving=Boolean(settings?.moving||jobId&&(!job||job.active||['running','queued'].includes(job.status)));
 useEffect(()=>{
  const refresh=()=>void window.lumina.command({type:'cache.settings'}).then((value:Settings)=>{
   setSettings(value);
   if(value.moving&&value.taskId)setJobId(value.taskId);
  }).catch(reason=>setError(userErrorMessage(reason)));
  refresh();
  window.addEventListener('lumina-cache-location-changed',refresh);
  return()=>{
   window.removeEventListener('lumina-cache-location-changed',refresh);
   const active=activeCheck.current;
   activeCheck.current=null;
   if(active)void window.lumina.command({type:'cache.cancelMovePreview',requestId:active.id}).catch(()=>{});
  };
 },[]);
 useEffect(()=>{
  if(!job||job.active||!['completed','failed','cancelled'].includes(job.status))return;
  void window.lumina.command({type:'cache.settings'}).then(setSettings).catch(reason=>setError(userErrorMessage(reason)));
  if(cacheMoveProgress(job).committed)window.dispatchEvent(new CustomEvent('lumina-cache-cleared'));
 },[job]);
 async function verify(directory:string,source:string){
  const request={id:crypto.randomUUID(),source,target:directory};
  activeCheck.current=request;
  setCheckError('');
  setCheck(request);
  try{
   const result:Plan=await window.lumina.command({type:'cache.movePreview',directory,requestId:request.id});
   if(activeCheck.current!==request)return;
   activeCheck.current=null;
   setCheck(null);
   setPlan(result);
  }catch(reason){
   if(activeCheck.current===request)setCheckError(userErrorMessage(reason));
  }
 }
 function cancelCheck(){
  const active=activeCheck.current;
  activeCheck.current=null;
  setCheck(null);
  if(active)void window.lumina.command({type:'cache.cancelMovePreview',requestId:active.id})
   .catch(reason=>setError(userErrorMessage(reason)));
 }
 async function choose(retry?:string){
  if(!settings||activeCheck.current)return;
  setBusy(true);setError('');
  try{
   const directory=retry??await window.lumina.pickFolder();
   if(directory&&directory!==settings.directory)void verify(directory,settings.directory);
  }catch(reason){setError(userErrorMessage(reason));}
  finally{setBusy(false);}
 }
 const result=job?.status==='completed'?t("缓存已移动到新位置{0}",[job.error?'；'+userErrorMessage(job.error):''])
  :job?.error?userErrorMessage(job.error):job?.status==='cancelled'?t('缓存位置保持不变'):null;
 return <section className="settings-panel cache-settings" aria-label={t('缓存设置')}>
  <div className="section-head"><div><h3>{t('缓存设置')}</h3><p>{t('管理缩略图、图片预览和视频兼容缓存的位置。')}</p></div></div>
  {settings&&<>
   <MigrationPath label={t('当前媒体缓存路径')} path={settings.directory}>
    <ActionButton className="ghost" disabled={busy||moving||Boolean(check||plan)} onClick={()=>choose()}>{t('更改缓存目录')}</ActionButton>
   </MigrationPath>
   <p className="dialog-hint">{t('选择新目录并确认后移动缓存。现有缓存保留当前位置；新安装且没有旧缓存时默认使用软件目录。')}</p>
   <p className="dialog-hint">{t('数据库、图库原文件和界面运行缓存保持原位。媒体缓存移动成功后切换使用，并清理已验证的旧副本；无法移动的文件会保留。')}</p>
  </>}
  {(jobId||settings?.retryDirectory)&&<div className="dialog-hint cache-move-status">
   {job&&<span role="status">{moving?cacheMoveProgress(job).text:result}</span>}
   {!moving&&settings?.retryDirectory&&<ActionButton className="ghost" disabled={busy||Boolean(check||plan)} onClick={()=>choose(settings.retryDirectory!)}>{t('重试上次迁移')}</ActionButton>}
   {jobId&&<ActionButton className="ghost" onClick={()=>setShowProgress(true)}>{t('查看进度')}</ActionButton>}
  </div>}
  {error&&<p className="form-error" role="alert">{error}</p>}
  {check&&<CacheCheckDialog check={check} error={checkError} onCancel={cancelCheck}/>}
  {plan&&<MigrationConfirm title={t('移动媒体缓存')} plan={plan} confirmLabel={t('确认移动')}
   description={t('复制并校验 {0} 个媒体缓存后切换位置。',[plan.count])} onClose={()=>setPlan(null)}
   onConfirm={async()=>{
    const value=await window.lumina.command({type:'cache.move',token:plan.token});
    setJobId(value.id);setShowProgress(true);
    announceBackgroundTask(value.id,'cache-move');
   }}>
   {plan.skipped>0&&<p className="dialog-hint">{t('{0} 个未识别或受保护的文件将保留原处。',[plan.skipped])}</p>}
  </MigrationConfirm>}
  {showProgress&&jobId&&<MigrationProgress kind="cache" {...progress} onClose={()=>setShowProgress(false)}
   onControl={async action=>{await window.lumina.command({type:'jobs.control',id:jobId,action});}}/>}
  <StoragePanel/>
 </section>;
}
