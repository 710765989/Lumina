import {RecoveryEntry} from './SecurityTools';
import {useEffect,useRef,useState} from 'react';
import type {LoginRecord,LoginRecordState} from '@lumina/contracts';
import {ActionButton,ActionForm} from './ActionControls';
import {securityChanged} from './security-state';
import {t} from './i18n';
import {userErrorMessage} from './user-error';

export function LoginPage({ready}:{ready:boolean}){
 const [records,setRecords]=useState<LoginRecord[]>([]),[selected,setSelected]=useState<string|null>(null),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[remember,setRemember]=useState(false),[automatic,setAutomatic]=useState(false),[saved,setSaved]=useState(false),[canRemember,setCanRemember]=useState(false),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const passwordField=useRef<HTMLInputElement>(null),usernameField=useRef<HTMLInputElement>(null);
 function choose(record:LoginRecord){setSelected(record.accountId);setUsername(record.username);setPassword('');setRemember(record.rememberPassword);setAutomatic(record.autoLogin);setSaved(record.rememberPassword);passwordField.current?.focus();}
 function apply(state:LoginRecordState){setRecords(state.items);setCanRemember(state.canRememberPassword);if(state.warning)setError(userErrorMessage(state.warning));return state;}
 useEffect(()=>{if(!ready)return;let stopped=false;async function load(){
  try{const state:LoginRecordState=await window.lumina.loginRecords({action:'list'});if(stopped)return;apply(state);if(state.items[0])choose(state.items[0]);const result=await window.lumina.loginRecords({action:'auto'});if(stopped)return;
   if(result.status?.user){securityChanged();return;}
   if(result.error){setError(userErrorMessage(result.error));const next:LoginRecordState=await window.lumina.loginRecords({action:'list'});if(stopped)return;apply(next);const current=next.items[0];if(current)choose(current);}
  }catch(reason){if(!stopped)setError(userErrorMessage(reason));}finally{if(!stopped)setBusy(false);}
 }void load();return()=>{stopped=true;};},[ready]);
 async function remove(record:LoginRecord){setBusy(true);setError('');try{apply(await window.lumina.loginRecords({action:'forget',accountId:record.accountId}));if(selected===record.accountId){setSelected(null);setUsername('');setPassword('');setRemember(false);setAutomatic(false);setSaved(false);usernameField.current?.focus();}}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}
 async function revoke(kind:'forgetPassword'|'disableAuto'){if(!selected)return;try{apply(await window.lumina.loginRecords({action:kind,accountId:selected}));}catch(reason){setError(userErrorMessage(reason));}}
 return <main className="auth-screen"><ActionForm className="auth-card" onSubmit={async event=>{event.preventDefault();if(busy||!username.trim()||!password&&!saved)return;setBusy(true);setError('');try{await window.lumina.loginRecords({action:'login',username,password,rememberPassword:remember,autoLogin:automatic,useSavedPassword:saved&&!password});setPassword('');securityChanged();}catch(reason){setError(userErrorMessage(reason));const state:LoginRecordState=await window.lumina.loginRecords({action:'list'});apply(state);const current=state.items.find(item=>item.accountId===selected);setSaved(Boolean(current?.rememberPassword));}finally{setBusy(false);}}}>
 <img src="./lumina-album-icon-256.png" alt=""/><h1>{t('登录 Lumina')}</h1><p>{t('本机图库账号，不需要联网。')}</p>
 {records.length>0&&<div className="login-records" role="group" aria-label={t('已登录过的账号')}>{records.map(record=><div className={`login-record${selected===record.accountId?' is-selected':''}`} key={record.accountId}><ActionButton type="button" className="login-record-select" disabled={busy} aria-pressed={selected===record.accountId} onClick={()=>{choose(record);setError('');}}><strong>{record.displayName}</strong><small>{record.username}</small></ActionButton><ActionButton type="button" className="login-record-remove" disabled={busy} aria-label={t('删除登录记录 {0}',[record.username])} title={t('仅移除此电脑的记录，不删除账号')} onClick={()=>remove(record)}>×</ActionButton></div>)}</div>}
 <label>{t('账号名')}<input ref={usernameField} autoFocus autoComplete="username" disabled={busy} maxLength={64} value={username} onChange={event=>{setUsername(event.target.value);setSelected(null);setPassword('');setRemember(false);setAutomatic(false);setSaved(false);}}/></label>
 <label>{t('密码')}<input ref={passwordField} type="password" autoComplete="current-password" disabled={busy} maxLength={128} value={saved&&!password?'********':password} onFocus={event=>{if(saved&&!password)event.target.select();}} onBeforeInput={event=>{if(saved&&!password){event.currentTarget.value='';setSaved(false);}}} onChange={event=>{setSaved(false);setPassword(event.target.value);}}/></label>
 <div className="login-options"><label><input type="checkbox" checked={remember} disabled={busy||!canRemember} onChange={event=>{setRemember(event.target.checked);if(!event.target.checked){setAutomatic(false);setSaved(false);void revoke('forgetPassword');}}}/>{t('记住密码')}</label><label><input type="checkbox" checked={automatic} disabled={busy||!canRemember} onChange={event=>{setAutomatic(event.target.checked);if(event.target.checked)setRemember(true);else void revoke('disableAuto');}}/>{t('自动登录')}</label></div>
 {automatic&&<small>{t('自动登录会同时记住密码，下次启动使用此账号。')}</small>}{!canRemember&&!busy&&<small>{t('当前系统无法安全保存密码，请手动输入。')}</small>}
 {error&&<p className="form-error" role="alert">{error}</p>}<ActionButton className="primary" disabled={!ready||busy||!username.trim()||!password&&!saved}>{busy?t('登录中…'):t('登录')}</ActionButton><small>{t('连续输错5次将锁定5分钟；退出登录后会关闭自动登录。')}</small>
 <RecoveryEntry/></ActionForm></main>;
}
