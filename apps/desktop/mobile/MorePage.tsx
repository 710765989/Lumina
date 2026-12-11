import {CertificateHelp} from './CertificateHelp';
import React,{useEffect,useState} from 'react';
import {translator,type Language} from './i18n';
import {InstallApp} from './InstallApp';
import {ConnectionHelp} from './ConnectionHelp';

export type ServerInfo={name:string;version:string;access:'view-only'};
type Session={accountName:string;expiresAt:number};
export function MorePage({language,session,loadInfo,onError,refresh=0,onLogout,logoutBusy=false}:{language:Language;session:Session|null;loadInfo:(signal:AbortSignal)=>Promise<ServerInfo>;onError:(error:unknown)=>void;refresh?:number;onLogout?:()=>void;logoutBusy?:boolean}){
 const t=translator(language),[info,setInfo]=useState<ServerInfo|null>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  setInfo(null);setFailed(false);if(!session){setBusy(false);return;}
  const abort=new AbortController();setBusy(true);
  void loadInfo(abort.signal).then(value=>{if(!abort.signal.aborted)setInfo(value);}).catch(error=>{if(!abort.signal.aborted){setFailed(true);onError(error);}}).finally(()=>{if(!abort.signal.aborted)setBusy(false);});
  return()=>abort.abort();
 },[session?.expiresAt,loadInfo,onError,refresh,retry]);
 return <div className="more-page"><section className="more-card" aria-labelledby="connection-title"><h2 id="connection-title">{t('连接信息')}</h2><span className={`connection-state${session?' connected':''}`}>{t(session?'已连接电脑':'尚未连接电脑')}</span><dl className="connection-info"><div><dt>{t('电脑端版本')}</dt><dd>{info?`${info.name} ${info.version}`:busy?<span role="status">{t('正在读取…')}</span>:failed?<button onClick={()=>setRetry(value=>value+1)}>{t('重试')}</button>:t('连接电脑后显示')}</dd></div><div><dt>{t('访问地址')}</dt><dd>{location.origin}</dd></div><div><dt>{t('连接协议')}</dt><dd>{location.protocol==='https:'?'HTTPS':'HTTP'}</dd></div>{session&&<><div><dt>{t('当前账号')}</dt><dd>{session.accountName==='本机图库'?t('本机图库'):session.accountName}</dd></div><div><dt>{t('访问权限')}</dt><dd>{t('仅查看')}</dd></div><div><dt>{t('连接有效期')}</dt><dd>{new Date(session.expiresAt).toLocaleString(language)}</dd></div></>}</dl><p className="more-note">{t('手机端读取电脑上的图库与缓存，电脑上的 Lumina 需要保持运行。')}</p></section><InstallApp language={language}/><CertificateHelp language={language}/><section className="more-card help-card"><ConnectionHelp language={language}/></section>{session&&onLogout&&<button className="mobile-logout" disabled={logoutBusy} onClick={onLogout}>{t(logoutBusy?'正在退出…':'退出登录')}</button>}</div>;
}
