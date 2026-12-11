import {RecoverySettings} from './SecurityTools';
import {desktopVisible} from './window-activity';
import {libraryContentChanged} from '@lumina/contracts';
import {clearLivePhotos} from './live-photos';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {SecurityStatus} from '@lumina/contracts';
import {t} from './i18n';
import {LoginPage} from './LoginPage';
import {userErrorMessage} from './user-error';
import {updateSecurity} from './security-state';
import {consumeRestoredPreferences} from './restore-preferences';
export function SecurityBoundary({children}:{children:ReactNode}){
 const [status,setStatus]=useState<SecurityStatus|null>(null),[error,setError]=useState(''),[loggingOut,setLoggingOut]=useState(false);
 const leaving=useRef(false);const [guideDismissed,setGuideDismissed]=useState(false);
 const prepared=useRef<{id:string;work:Promise<boolean>}|null>(null);
 useEffect(()=>{let stopped=false,revision=0;async function refresh(){if(leaving.current)return;const current=++revision;try{const value:SecurityStatus=await window.lumina.command({type:'security.status'});if(stopped||current!==revision)return;
   if(value.user?.role==='admin'){
    if(prepared.current?.id!==value.user.id)prepared.current={id:value.user.id,work:consumeRestoredPreferences()};
    if(await prepared.current.work){window.location.reload();return;}
   }else prepared.current=null;
   if(stopped||current!==revision)return;updateSecurity(value);setStatus(value);if(value.enabled&&!value.user){document.documentElement.dataset.startup='ready';window.lumina.startup({phase:'ready'});}
  }catch(reason){prepared.current=null;if(!stopped)setError(userErrorMessage(reason));}}
  const beginLogout=()=>{revision++;leaving.current=true;setError('');setLoggingOut(true);clearLivePhotos();};
  const finishLogout=(event:Event)=>{revision++;leaving.current=false;const detail=(event as CustomEvent<{status?:SecurityStatus;error?:unknown}>).detail;if(detail.status){updateSecurity(detail.status);setStatus(detail.status);}else{setError(userErrorMessage(detail.error));void refresh();}setLoggingOut(false);};
  window.addEventListener('lumina-logout-started',beginLogout);window.addEventListener('lumina-logout-finished',finishLogout);
  void refresh();const changed=window.lumina.onLibraryChanged(change=>{if(libraryContentChanged(change))clearLivePhotos();});const stop=window.lumina.onSecurityChanged(()=>{clearLivePhotos();void refresh();});window.addEventListener('lumina-security-refresh',refresh);window.addEventListener('focus',refresh);const timer=setInterval(()=>{if(desktopVisible())void refresh();},30000);return()=>{stopped=true;window.removeEventListener('lumina-logout-started',beginLogout);window.removeEventListener('lumina-logout-finished',finishLogout);stop();changed();clearInterval(timer);window.removeEventListener('lumina-security-refresh',refresh);window.removeEventListener('focus',refresh);};
 },[]);
 if(loggingOut)return <main className="auth-screen" aria-busy="true"><div className="auth-card" role="status"><img src="./lumina-album-icon-256.png" alt=""/><h1>{t('正在退出登录…')}</h1></div></main>;
 if(status&&(!status.enabled||status.user))return <><div className={status.user?.role==='member'?'account-member':'account-admin'} key={`${status.user?.id}:${status.user?.version}`}>{children}</div>{status.user?.role==='admin'&&!guideDismissed&&sessionStorage.getItem('lumina.recovery-onboarding')==='1'&&<RecoverySettings onboarding onDismiss={()=>setGuideDismissed(true)}/>} {error&&<p className="auth-boundary-error form-error" role="alert">{error}</p>}</>;
 return <><LoginPage ready={Boolean(status)}/>{error&&<p className="auth-boundary-error form-error" role="alert">{error}</p>}</>;
}
