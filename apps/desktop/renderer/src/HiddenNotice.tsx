import {useEffect,useState} from 'react';
import {ActionButton} from './ActionControls';
import {allowed,useSecurity} from './security-state';
import {useModalEscape} from './useModalEscape';
import {t} from './i18n';
export function announceFirstHide(){window.dispatchEvent(new Event('lumina-hidden-notice'));}
export function HiddenNotice({onManage}:{onManage:()=>void}){
 const account=useSecurity(),[open,setOpen]=useState(false);const key='lumina-hidden-notice-v1:'+(account.user?.id??'local');
 useEffect(()=>{function show(){if(!(['manageHiddenMedia','manageHiddenTags','manageHiddenDirectories'] as const).some(key=>allowed(key)))return;try{if(localStorage.getItem(key)==='seen')return;localStorage.setItem(key,'seen');}catch{}setOpen(true);}window.addEventListener('lumina-hidden-notice',show);return()=>window.removeEventListener('lumina-hidden-notice',show);},[key]);
 const ref=useModalEscape<HTMLElement>(()=>setOpen(false));
 if(!open)return null;
 return <div className="dialog-backdrop"><section ref={ref} className="tag-dialog" role="dialog" aria-modal="true" aria-label={t('已隐藏，在哪里找回？')}><div className="dialog-head"><strong>{t('已隐藏，在哪里找回？')}</strong></div><div className="library-fields"><p>{t('可在「账号管理 → 隐藏图库」查看和恢复隐藏内容。标签和目录也可通过旁边的「管理隐藏标签」「管理隐藏目录」恢复，按账号权限显示入口。')}</p><p className="dialog-hint">{t('隐藏不会删除或加密原文件。此提示仅在当前账号首次隐藏时显示。')}</p></div><div className="dialog-footer library-dialog-actions"><ActionButton className="ghost" onClick={()=>{setOpen(false);onManage();}}>{t('前往管理')}</ActionButton><ActionButton className="primary" onClick={()=>setOpen(false)}>{t('知道了')}</ActionButton></div></section></div>;
}
