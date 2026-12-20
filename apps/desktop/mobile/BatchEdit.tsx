import React,{useEffect,useMemo,useRef,useState} from 'react';
import {post,tagChoices,type ChoiceTag,type MobileApi,type MobilePermissions} from './TransferPanel';
import {translator,type Language} from './i18n';

type Choice={name:string;path:string[]};
type Props={ids:string[];language:Language;permissions:MobilePermissions;api:MobileApi;close:()=>void;done:(message:string)=>void};
export const batchLimit=100;
export function BatchEdit({ids,language,permissions,api,close,done}:Props){
 const t=translator(language);
 const actions=[
  ...(permissions.editTags?['添加标签','移除标签']:[]),
  ...(permissions.editAlbums?['加入相册','从相册移出']:[])
 ];
 const [action,setAction]=useState(actions[0]??''),[query,setQuery]=useState(''),[value,setValue]=useState('');
 const [tags,setTags]=useState<ChoiceTag[]>([]),[common,setCommon]=useState<Choice[]>([]);
 const [albums,setAlbums]=useState<{id:string;name:string}[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState('');
 const lock=useRef(false),alive=useRef(true);
 const tagAction=action==='添加标签'||action==='移除标签';
 const choices=useMemo(()=>action==='移除标签'?common:tagChoices(tags),[action,tags,common]);
 const matching=choices.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0,100);
 useEffect(()=>{
  alive.current=true;
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!lock.current)close();};
  addEventListener('keydown',escape);
  return()=>{alive.current=false;document.body.style.overflow=overflow;removeEventListener('keydown',escape);};
 },[]);
 useEffect(()=>{
  const abort=new AbortController();let current=true;
  setLoading(true);setError('');setValue('');setQuery('');
  async function fetchChoices(){
   const options={signal:abort.signal};
   if(action==='移除标签'){
    const result=await api<{items:Choice[]}>('/api/edit',{...options,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'media.commonTags',mediaIds:ids})});
    if(current)setCommon(result.items);
   }else if(tagAction){
    const result=await api<{items:ChoiceTag[]}>('/api/tags?counts=0',options);
    if(current)setTags(result.items);
   }else{
    const result=await api<{items:{id:string;name:string;kind:string}[]}>('/api/albums',options);
    if(current)setAlbums(result.items.filter(row=>row.kind==='ordinary'));
   }
  }
  void fetchChoices().catch(e=>{if(current)setError(e.message);}).finally(()=>{if(current)setLoading(false);});
  return()=>{current=false;abort.abort();};
 },[action,ids]);
 async function submit(){
  if(lock.current||loading||!actions.includes(action)||!value)return;
  lock.current=true;setBusy(true);setError('');
  let submitted=false;
  try{
   const command=tagAction?{type:'media.batchTag',action:action==='添加标签'?'add':'remove',pathIds:JSON.parse(value),mediaIds:ids}:
    {type:action==='加入相册'?'albums.addMedia':'albums.removeMedia',id:value,mediaIds:ids};
   const result=await post(api,'/api/edit',command);
   submitted=true;
   if(result.id){
    for(let n=0;n<16&&alive.current;n++){
     const task=await post(api,'/api/edit',{type:'batch.status',id:result.id});
     if(!alive.current)return;
     if(task.status==='completed')break;
     if(!['running','queued'].includes(task.status)||n===15){
      done(t(['running','queued'].includes(task.status)?'已提交，请在电脑任务列表查看进度。':'任务未全部完成，请在电脑任务列表查看结果。'));return;
     }
     setProgress(t('正在处理 {0} / {1}',[task.processed,task.total]));
     await new Promise(resolve=>setTimeout(resolve,350));
    }
   }
   if(alive.current)done(t('已完成{0} · {1} 项',[t(action),ids.length]));
  }catch(e){
   if(!alive.current)return;
   if(submitted){done(t('已提交，请在电脑任务列表查看进度。'));return;}
   setError((e as Error).message);
  }finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <div className="batch-sheet" onClick={e=>{if(e.target===e.currentTarget&&!lock.current)close();}}>
  <section role="dialog" aria-modal="true" aria-label={t('批量编辑')} className="mobile-panel">
   <div className="batch-title"><h2>{t('批量编辑')} · {t('已选 {0} 项',[ids.length])}</h2><button disabled={busy} onClick={close}>{t('关闭')}</button></div>
   <label>{t('操作')}<select aria-label={t('操作')} value={action} disabled={busy} onChange={e=>setAction(e.target.value)}>{actions.map(key=><option key={key} value={key}>{t(key)}</option>)}</select></label>
   {loading?<p role="status">{t('正在加载…')}</p>:tagAction?<>{action==='移除标签'&&<small>{t('仅显示所选媒体共有的标签路径。')}</small>}
     <label>{t('搜索标签')}<input value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setValue('');}}/></label>
     <select aria-label={t('选择标签')} disabled={busy||!matching.length} value={value} onChange={e=>setValue(e.target.value)}>
      <option value="">{t(matching.length?'选择标签':'没有匹配的标签')}</option>
      {matching.map(row=><option key={JSON.stringify(row.path)} value={JSON.stringify(row.path)}>{row.name}</option>)}
     </select></>:
    <select aria-label={t('选择相册')} value={value} disabled={busy} onChange={e=>setValue(e.target.value)}>
     <option value="">{t('选择相册')}</option>{albums.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
    </select>}
   {error&&<p role="alert">{t(error)}</p>}
   <button className="primary" disabled={busy||loading||!value} onClick={()=>void submit()}>
    {busy?progress||t('正在处理…'):t(action)}
   </button>
  </section>
 </div>;
}
