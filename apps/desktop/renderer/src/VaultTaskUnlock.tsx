import {useEffect,useRef,useState} from 'react';
import {ActionButton,ActionForm} from './ActionControls';
import {useModalEscape} from './useModalEscape';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
import {announceBackgroundTask} from './BackgroundTaskNotice';

export function useVaultTaskControl(){
 const [request,setRequest]=useState<{resolve:(value:boolean)=>void}|null>(null),pending=useRef(request);pending.current=request;
 useEffect(()=>()=>pending.current?.resolve(false),[]);
 async function control(task:{id:string;kind:string},action:string){
  if(task.kind==='vault'&&!['pause','cancel'].includes(action)){
   const status=await window.lumina.command({type:'vault.status'});
   if(!status.unlocked){const allowed=await new Promise<boolean>(resolve=>setRequest({resolve}));if(!allowed)return {cancelled:true};}
  }
  const result=await window.lumina.command({type:'jobs.control',id:task.id,action});
  if(['resume','retry'].includes(action))announceBackgroundTask(task.id,task.kind);
  return result;
 }
 const close=(value:boolean)=>{request?.resolve(value);setRequest(null);};
 return {control,prompt:request?<VaultTaskUnlock onCancel={()=>close(false)} onUnlocked={()=>close(true)}/>:null};
}
function VaultTaskUnlock({onCancel,onUnlocked}:{onCancel:()=>void;onUnlocked:()=>void}){
 const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const ref=useModalEscape<HTMLFormElement>(onCancel,busy);
 return <div className="dialog-backdrop"><ActionForm ref={ref} className="tag-dialog library-form" role="dialog" aria-modal="true" aria-label={t('解锁并恢复保险库任务')} onSubmit={async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');try{await window.lumina.command({type:'vault.unlock',password});setPassword('');onUnlocked();}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}}><div className="dialog-head"><strong>{t('解锁并恢复保险库任务')}</strong></div><div className="library-fields"><p className="dialog-hint">{t('保险库已锁定，验证当前管理员密码后继续此任务。')}</p><label>{t('当前管理员密码')}<input autoFocus type="password" autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>{error&&<p role="alert" className="form-error">{error}</p>}</div><div className="dialog-footer library-dialog-actions"><ActionButton type="button" className="ghost" disabled={busy} onClick={onCancel}>{t('取消')}</ActionButton><ActionButton type="submit" className="primary" disabled={busy||!password}>{busy?t('正在验证…'):t('解锁并继续')}</ActionButton></div></ActionForm></div>;
}
