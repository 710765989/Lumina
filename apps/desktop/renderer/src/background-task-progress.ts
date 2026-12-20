import {t} from './i18n';
import {cacheMoveProgress} from './cache-move-progress';
import {taskInformation} from './task-information';
import {userErrorMessage} from './user-error';

export type TaskNotice={id:string;text:string;status:'running'|'success'|'error'|'paused'|'cancelled'};
const labels:Record<string,string>={'share-preview':'准备水印分享','vault-move':'迁移保险库','cache-move':'移动缓存',import:'导入媒体','cache-cleanup':'清理缓存','directory-rules':'目录规则整理',thumbnail:'生成缩略图',tags:'编辑标签',delete:'删除',restore:'还原',purge:'清理回收站',visibility:'更新隐藏状态',export:'导出',duplicates:'重复检测',similar:'相似检测',geo:'地理整理',vault:'加密保险库',scan:'目录扫描','video-preview':'兼容视频预览'};
export function queuedTaskNotice(id:string,kind:string):TaskNotice{return {id,status:'running',text:`${t(labels[kind]??'任务')} · ${t('已加入处理队列')}`};}
export function backgroundTaskProgress(job:any,kind:string):TaskNotice{
 const label=kind==='vault'?taskInformation({...job,kind}).title:t(labels[kind]??'任务'),base={id:job.id};
 if(!job.active&&['completed','failed','cancelled'].includes(job.status)){
  if(job.status==='completed')return {...base,status:'success',text:t('{0}成功 · {1} 项',[label,job.counts?.completed??job.processed])};
  if(job.status==='cancelled')return {...base,status:'cancelled',text:t('{0}已取消 · 已处理 {1}/{2} 项',[label,job.processed,job.total])};
  return {...base,status:'error',text:kind==='vault'||!Object.keys(job.counts??{}).length?t('{0}未完成 · 已处理 {1}/{2} 项',[label,job.processed,job.total])+(job.error?` · ${userErrorMessage(job.error)}`:''):t('{0}完成 · {1} 项成功，{2} 项失败',[label,job.counts?.completed??0,job.counts?.failed??0])};
 }
 const state=job.status==='paused'?t('已暂停'):job.status==='queued'?t('已加入处理队列'):t('正在后台处理'),percent=Math.max(0,Math.min(99,Math.floor(job.processed/Math.max(1,job.total)*100)));
 const progress=kind==='cache-move'?`${cacheMoveProgress(job).text}${!job.committed?t(' · 新预览暂时等待'):''}`:t('{0}{1} · {2}/{3} 项 · {4}%',[label,state,job.processed,job.total,percent]);
 const phase=['vault','vault-move'].includes(kind)&&['running','queued'].includes(job.status)&&job.info?.phase?` · ${t(job.info.phase)} ${Math.max(0,Math.min(100,job.info.currentPercent??0))}%`:'';
 return {...base,status:job.status==='paused'?'paused':'running',text:progress+phase};
}
