import {t,translateMessage} from './i18n';
import {ActionButton} from './ActionControls';
import {usePageLocation} from './useAppNavigation';
import {MediaCompareDialog} from './MediaCompareDialog';
import {userErrorMessage} from './user-error';
import {startBackgroundJob} from './BackgroundTaskNotice';
import { useEffect, useRef, useState } from 'react';
import { DeleteDialog, JobDialog } from './OrganizationPages';
import type { VirtualMediaGrid } from './VirtualMediaGrid';
import { type Media, mediaName, bytesText } from './media-types';
type Props=Omit<React.ComponentProps<typeof VirtualMediaGrid>,'items'|'onEndReached'> & {active?:boolean;revision:number;onMediaChange:(items:Media[])=>void;onChanged:()=>Promise<void>;onClear:()=>void};
type Row=Media & {contentHash?:string;similarity?:number;exactDuplicate?:boolean;isRepresentative?:boolean;width?:number;height?:number};
type Plan={mediaIds:string[];revision:string;sizeBytes:number;keepCount?:number;emptyGroups:number;groups:{hash:string;keep:Row|null;retained?:Row[];remove:Row[]}[]};
export function DuplicatePage({active=true,revision,onMediaChange,onChanged,onClear,...grid}:Props) {
  const [mode,setMode]=useState<'duplicates'|'similar'>('duplicates');const [level,setLevel]=useState('standard');
  const [groups,setGroups]=useState<Row[][]>([]);const [coverage,setCoverage]=useState({indexed:0,total:0});
  const [kept,setKept]=useState<Record<string,string>>({});const [limit,setLimit]=useState(40);const [expanded,setExpanded]=useState<Record<string,number>>({});
  const [loading,setLoading]=useState(false);const [error,setError]=useState('');const [jobId,setJobId]=useState<string|null>(null);
  useEffect(()=>{const home=(event:Event)=>{if((event as CustomEvent).detail==='duplicates'){setMode('duplicates');setLevel('standard');}};window.addEventListener('lumina-page-home',home);window.addEventListener('lumina-page-back',home);return()=>{window.removeEventListener('lumina-page-home',home);window.removeEventListener('lumina-page-back',home);};},[]);
  const [similarRemovals,setSimilarRemovals]=useState(new Set<string>());const [duplicateRemovals,setDuplicateRemovals]=useState(new Set<string>());const [comparison,setComparison]=useState<{representative:Row;current:Row}|null>(null);
  const [largestPreference,setLargestPreference]=useState(false);const [allowDeleteAll,setAllowDeleteAll]=useState(false);
  const [plan,setPlan]=useState<(Plan & {mode:'duplicates'|'similar';hash?:string;keepIds:string[];keepLargest:boolean;level:string;removeIds?:string[]})|null>(null);const [planning,setPlanning]=useState(false);
  const request=useRef(0);const latest=useRef({mode,level});latest.current={mode,level};
  const seenRevision=useRef(revision);
  async function load(quiet=false){const token=++request.current;if(!quiet)setLoading(true);setError('');const scope=latest.current;
    try {const result=await window.lumina.command(scope.mode==='duplicates'?{type:'duplicates.list'}:{type:'similar.list',level:scope.level});
      if(request.current!==token)return;const next:Row[][]=scope.mode==='duplicates'?result:result.groups.map((group:any)=>group.items);
      setGroups(next);const ids=new Set(next.flatMap(group=>group.map(row=>row.id)));setDuplicateRemovals(current=>new Set([...current].filter(id=>ids.has(id))));setSimilarRemovals(current=>new Set([...current].filter(id=>ids.has(id))));setComparison(current=>current && ids.has(current.representative.id) && ids.has(current.current.id)?current:null);onMediaChange(next.flat());if(scope.mode==='similar')setCoverage({indexed:result.indexed,total:result.total});
    }catch(reason){if(request.current===token)setError(userErrorMessage(reason));}finally{if(request.current===token)setLoading(false);}
  }
  useEffect(()=>{setGroups([]);setSimilarRemovals(new Set());setDuplicateRemovals(new Set());onClear();setLimit(40);void load();return()=>{request.current++;};},[mode,level]);
  useEffect(()=>{if(!active || seenRevision.current===revision)return;seenRevision.current=revision;void load(true);},[revision,active]);
  const keeper=(group:Row[])=>group.find((row)=>row.id===kept[group[0]!.contentHash??group[0]!.id])??group.find(row=>row.isRepresentative)??group[0]!;
  const removals=mode==='duplicates'?duplicateRemovals:similarRemovals;
  function changeRemovals(update:(current:Set<string>)=>Set<string>){(mode==='duplicates'?setDuplicateRemovals:setSimilarRemovals)(update);}
  function toggleRemoval(id:string){changeRemovals(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});}
  function chooseKeeper(key:string,id:string){
    setKept(value=>({...value,[key]:id}));
    setDuplicateRemovals(current=>{
      if(!current.has(id))return current;
      const next=new Set(current);
      next.delete(id);
      return next;
    });
  }
  function otherCopies(group:Row[]){
    const keepId=keeper(group).id;
    return group.filter(row=>row.id!==keepId);
  }
  function allSelected(rows:Row[]){return rows.length>0&&rows.every(row=>removals.has(row.id));}
  function toggleGroup(group:Row[]){
    const copies=mode==='duplicates'?otherCopies(group):group;
    const clear=mode==='duplicates'?group.some(row=>removals.has(row.id)):allSelected(group);
    changeRemovals(current=>{
      const next=new Set(current);
      for(const row of group)next.delete(row.id);
      if(!clear)for(const row of copies)next.add(row.id);
      return next;
    });
  }
  const comparisonGroup=comparison?groups.find(group=>group.some(row=>row.id===comparison.current.id) && group.some(row=>row.id===comparison.representative.id)):undefined;
  const comparisonItems=comparisonGroup?.filter(row=>row.id!==comparison?.representative.id)??[];const comparisonIndex=comparisonItems.findIndex(row=>row.id===comparison?.current.id);
  function navigateComparison(step:number){const next=comparisonItems[comparisonIndex+step];if(next)setComparison(value=>value?{...value,current:next}:null);}
  const all=groups.flat();const extras=mode==='duplicates'?groups.flatMap(otherCopies):all;
  async function preview(hash?:string){setPlanning(true);setError('');try{const current:Row[][]=await window.lumina.command({type:'duplicates.list'});const chosen=current.filter((group)=>!hash || group[0]?.contentHash===hash).map((group)=>keeper(group).id);const removeIds=[...duplicateRemovals].filter(id=>current.some(group=>(!hash || group[0]?.contentHash===hash) && group.some(row=>row.id===id)));const result:Plan=await window.lumina.command({type:'duplicates.cleanupPreview',keepIds:chosen,hash,removeIds});if(!result.mediaIds.length)throw new Error("请先勾选要删除的重复副本");setAllowDeleteAll(false);setPlan({...result,mode:'duplicates',keepIds:chosen,hash,keepLargest:false,level,removeIds});}catch(reason){setError(userErrorMessage(reason));}finally{setPlanning(false);}}
  async function previewSimilar(keepLargest=false){setLargestPreference(keepLargest);setPlanning(true);setError('');try{const result:Plan=await window.lumina.command({type:'similar.cleanupPreview',level,keepLargest,removeIds:[...similarRemovals]});if(!result.mediaIds.length)throw new Error("请先勾选要删除的相似照片");setAllowDeleteAll(false);setPlan({...result,mode:'similar',keepIds:[],keepLargest,level,removeIds:[...similarRemovals]});}catch(reason){setLargestPreference(plan?.keepLargest??false);setError(userErrorMessage(reason));}finally{setPlanning(false);}}
  usePageLocation('duplicates',{mode,level},location=>{setMode(location?.mode==='similar'?'similar':'duplicates');setLevel(location?.level??'standard');},()=>load());
  return <section className="content organization-page duplicate-page">
    <div className="section-head"><div><h2>{t("重复与相似检测")}</h2><p>{mode==='duplicates'?t("按文件内容核验，只删除勾选的文件。"):t("按视觉特征查找相近照片，需人工比较确认。视频暂不参与相似检测。")}</p></div><div className="section-actions"><ActionButton className="ghost" disabled={loading || planning} onClick={()=>load()}>{t("刷新")}</ActionButton><ActionButton className="primary" disabled={planning} onClick={async()=>{try{const job=await startBackgroundJob({type:'jobs.start',kind:mode});}catch(reason){setError(userErrorMessage(reason));}}}>{mode==='duplicates'?t("开始检测"):t("检测相似照片")}</ActionButton></div></div>
    <div className="detection-tabs"><ActionButton className={mode==='duplicates'?'active':''} disabled={planning} onClick={()=>setMode('duplicates')}>{t("完全重复")}</ActionButton><ActionButton className={mode==='similar'?'active':''} disabled={planning} onClick={()=>setMode('similar')}>{t("相似照片")}</ActionButton>{mode==='similar' && <><label>{t("匹配程度")}<select aria-label={t("相似匹配程度")} value={level} onChange={(event)=>setLevel(event.target.value)}><option value="strict">{t("严格")}</option><option value="standard">{t("标准")}</option><option value="relaxed">{t("宽松")}</option></select></label><span>{coverage.indexed} / {coverage.total}{t("张照片已有特征")}</span></>}</div>
    <div className="duplicate-summary" aria-live="polite"><div><strong>{groups.length}{t("组 ·")}{all.length} {mode==='duplicates'?t("个重复文件"):t("张相似照片")}</strong><span>{t("总计")}{bytesText(all.reduce((sum,row)=>sum+row.sizeBytes,0))}{mode==='duplicates' && t(" · 多余副本 {0} 项 · 可释放 {1}", [extras.length, bytesText(extras.reduce((sum,row)=>sum+row.sizeBytes,0))])}</span><span>{t("已勾选")}{removals.size}{t("项")}</span></div><div className="section-actions"><ActionButton className="ghost" disabled={loading || planning || !groups.length} aria-pressed={allSelected(extras)} onClick={()=>changeRemovals(current=>current.size?new Set():new Set(extras.map(row=>row.id)))}>{removals.size?t("清空勾选"):t("全选")}</ActionButton><ActionButton className="ghost" disabled={loading || planning || !removals.size} onClick={()=>(mode==='duplicates'?preview():previewSimilar())}>{t("删除")}</ActionButton></div></div>
    <p className="detection-selection-hint">{mode==='duplicates'?t("全选会跳过每组的保留文件。仍可手动勾选保留文件，删除整组需额外确认。"):t("全选包含代表照片。删除整组需额外确认。")}</p>
    {error && <p role="alert" className="form-error">{translateMessage(error)}</p>}{loading && <p role="status" className="dialog-hint">{mode==='similar'?t("正在对比照片特征…"):t("正在核对重复文件…")}</p>}
    <div className={`duplicate-groups ${mode==='similar'?'similar-mode':''}`} onScroll={(event)=>{const node=event.currentTarget;if(node.scrollTop+node.clientHeight>node.scrollHeight-200)setLimit((value)=>Math.min(groups.length,value+40));}}>
      {groups.slice(0,limit).map((group,index)=>{const key=group[0]!.contentHash??group[0]!.id;const keep=keeper(group);const shown=expanded[key]??16;return <section key={key}><div className="duplicate-group-head"><h3>{mode==='duplicates'?t("重复组"):t("相似组")} {index+1} · {group.length}{t("项")}</h3><div className="section-actions">{mode==='similar'?<label className="duplicate-selection-cell"><input type="checkbox" aria-label={t("相似组 {0} 全选", [index+1])} checked={allSelected(group)} ref={node=>{if(node)node.indeterminate=!allSelected(group)&&group.some(row=>removals.has(row.id));}} disabled={planning || loading} onChange={()=>toggleGroup(group)}/></label>:<ActionButton className="ghost" disabled={planning || loading} aria-pressed={allSelected(otherCopies(group))} onClick={()=>toggleGroup(group)}>{group.some(row=>removals.has(row.id))?t("清空勾选"):t("全选")}</ActionButton>}{mode==='duplicates' && <ActionButton className="ghost" disabled={planning || loading || !group.some(row=>duplicateRemovals.has(row.id))} onClick={()=>preview(group[0]?.contentHash)}>{t("删除本组勾选项")}</ActionButton>}</div></div>
        {group.slice(0,shown).map((row,rowIndex)=><div key={row.id} className={grid.selected.has(row.id)?'media-row selected':'media-row'} onClick={(event)=>grid.onToggle(row.id,event)} onDoubleClick={()=>grid.onOpen(row)} onContextMenu={(event)=>grid.onContextMenu(row,event)}><img src={window.lumina.mediaUrl('thumbnail',row.id)} alt=""/><div><strong>{mediaName(row)}</strong><small>{row.absolutePath}</small>{mode==='similar' && <small>{row.isRepresentative?t("代表照片"):t("与代表照片相似度 {0}%", [row.similarity])} · {row.width} × {row.height}</small>}</div><span>{bytesText(row.sizeBytes)}</span>{row.id!==keep.id && <ActionButton className="ghost" onClick={event=>{event.stopPropagation();setComparison({representative:keep,current:row});}}>{t("对比")}</ActionButton>}{mode==='duplicates' && <ActionButton className="ghost keep-copy" disabled={keep.id===row.id} aria-label={t(keep.id===row.id?"保留文件 {0}":"保留此项 {0}", [mediaName(row)])} onClick={event=>{event.stopPropagation();chooseKeeper(key,row.id);}}>{keep.id===row.id?t("保留文件"):t("保留此项")}</ActionButton>}<label className={mode==='similar'?'similar-delete-choice duplicate-selection-cell':'similar-delete-choice'} onClick={event=>event.stopPropagation()}><input type="checkbox" aria-label={t("删除 {0}", [mediaName(row)])} checked={removals.has(row.id)} onChange={()=>toggleRemoval(row.id)}/>{mode==='duplicates' && t("删除此项")}</label></div>)}
        {group.length>shown && <ActionButton className="ghost" onClick={()=>setExpanded((value)=>({...value,[key]:shown+40}))}>{t("显示更多文件 · 还有")}{group.length-shown}{t("项")}</ActionButton>}</section>;})}
      {!loading && !groups.length && <div className="empty compact"><h3>{mode==='duplicates'?t("暂无内容相同的文件"):t("暂无达到匹配程度的相似照片")}</h3><p>{mode==='duplicates'?t("运行检测后会在这里显示结果。"):t("可先运行检测，或调整匹配程度后查看。")}</p></div>}
      {groups.length>limit && <p className="load-more-hint">{t("继续下滑加载更多分组")}</p>}
    </div>
    {comparison && <MediaCompareDialog exact={mode==='duplicates'} representative={comparison.representative} current={comparison.current} selected={removals} onToggle={toggleRemoval} position={comparisonIndex} total={comparisonItems.length} onNavigate={navigateComparison} onClose={()=>setComparison(null)}/>}
    {jobId && <JobDialog id={jobId} onClose={()=>{setJobId(null);void load();void onChanged();}}/>}
    {plan && <DeleteDialog onJobStarted={()=>{onClear();}} cleanup={{kind:plan.mode,revision:plan.revision,keepIds:plan.keepIds,hash:plan.hash,level:plan.level,keepLargest:plan.keepLargest,removeIds:plan.removeIds,allowDeleteAll}} ids={plan.mediaIds} blocked={planning || Boolean(plan.emptyGroups && !allowDeleteAll)} beforeDelete={()=>window.lumina.command(plan.mode==='duplicates'?{type:'duplicates.validateCleanup',keepIds:plan.keepIds,revision:plan.revision,hash:plan.hash,removeIds:plan.removeIds,allowDeleteAll}:{type:'similar.validateCleanup',level:plan.level,keepLargest:plan.keepLargest,revision:plan.revision,removeIds:plan.removeIds,allowDeleteAll})} introduction={(busy)=><div className="cleanup-preview"><strong>{t("本次删除")}{plan.mediaIds.length}{t("个文件 · 占用")}{bytesText(plan.sizeBytes)}</strong><p>{t("本次共保留")}{plan.keepCount??0}{t("份文件")}{plan.mode==='similar'?t("；相似照片可能包含不同内容，请核对后确认。"):'。'}</p>{plan.emptyGroups>0 && <div className="whole-group-warning" role="alert"><strong>{t("已勾选")}{plan.emptyGroups}{t("组的全部文件，这些组将不保留任何文件。")}</strong><label className="check-label"><input type="checkbox" checked={allowDeleteAll} disabled={busy || planning} onChange={event=>setAllowDeleteAll(event.target.checked)}/>{t("我确认删除这些组的全部文件")}</label></div>}{plan.mode==='similar' && <label className="check-label"><input type="checkbox" checked={largestPreference} disabled={busy || planning} onChange={(event)=>void previewSimilar(event.target.checked)}/>{t("保留最大文件")}<small>{t("勾选后始终保留最大文件；未勾选时按手动勾选删除")}</small></label>}{planning && <p role="status">{t("正在重新计算保留项…")}</p>}<details><summary>{t("查看保留项")}</summary>{plan.keepCount===0 && <p>{t("本次涉及的组没有保留项。")}</p>}{plan.groups.flatMap((group)=>(group.retained??(group.keep?[group.keep]:[])).map((keep)=><p key={keep.id}>{mediaName(keep)} · {bytesText(keep.sizeBytes)}<small>{keep.absolutePath}</small></p>))}</details></div>} onClose={()=>setPlan(null)} onDone={async()=>{onClear();await onChanged();setSimilarRemovals(new Set());setDuplicateRemovals(new Set());await load(true);}}/>}
  </section>;
}
