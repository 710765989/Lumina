import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ActionButton} from './ActionControls';
import {useModalEscape} from './useModalEscape';
import {useLanguage} from './LanguageSettings';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
export function WindowCloseDialog(){
 useLanguage();const [request,setRequest]=useState<{id:string;error?:string}>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false),primary=useRef<HTMLButtonElement>(null);
 useEffect(()=>window.lumina.onWindowCloseRequest(value=>{setRequest(value);setError(value.error??'');}),[]);
 async function choose(choice:'tray'|'quit'|'cancel'){
  if(!request||lock.current)return;if(!request.id){setRequest(undefined);return;}lock.current=true;setBusy(true);setError('');
  try{await window.lumina.native({action:'window-close-choice',requestId:request.id,choice});setRequest(undefined);}catch(reason){setError(userErrorMessage(reason));}finally{lock.current=false;setBusy(false);}
 }
 const panel=useModalEscape<HTMLElement>(()=>void choose('cancel'),busy);
 useEffect(()=>{if(!request)return;const previous=document.activeElement as HTMLElement|null;primary.current?.focus();const trap=(event:KeyboardEvent)=>{if(event.key!=='Tab'||!panel.current)return;const buttons=Array.from(panel.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(!buttons.length){event.preventDefault();return;}const index=buttons.indexOf(document.activeElement as HTMLButtonElement);event.preventDefault();buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();};window.addEventListener('keydown',trap,true);return()=>{window.removeEventListener('keydown',trap,true);if(previous?.isConnected)previous.focus({preventScroll:true});};},[request?.id]);
 if(!request)return null;
 return createPortal(<div className="dialog-backdrop window-close-backdrop"><section ref={panel} className="tag-dialog window-close-dialog" role="dialog" aria-modal="true" aria-label={t('关闭 Lumina')} aria-describedby="window-close-description"><div className="dialog-head"><div className="window-close-brand"><img src="./lumina-album-icon-256.png" alt=""/><div><small>LUMINA</small><strong>{t('关闭窗口后如何运行？')}</strong></div></div><ActionButton className="ghost window-close-dismiss" aria-label={t('取消')} disabled={busy} onClick={()=>choose('cancel')}>×</ActionButton></div><div className="library-fields"><p id="window-close-description">{t('隐藏到系统托盘后，局域网查看和后台任务继续运行。退出软件会停止局域网服务。')}</p><p className="dialog-hint window-close-hint">{t('本次选择会被记住，可在“常规 → 窗口与后台运行”中修改。')}</p>{error&&<p role="alert" className="form-error">{error}</p>}</div><div className="dialog-footer library-dialog-actions"><ActionButton className="ghost" disabled={busy} onClick={()=>choose('cancel')}>{t('取消')}</ActionButton>{request.id&&<><ActionButton className="ghost" disabled={busy} onClick={()=>choose('quit')}>{t('退出软件')}</ActionButton><ActionButton ref={primary} className="primary" disabled={busy} onClick={()=>choose('tray')}>{t('隐藏到系统托盘')}</ActionButton></>}</div></section></div>,document.body);
}
