import {CertificateHelp} from './CertificateHelp';
import React,{useEffect,useState} from 'react';
import {translator,type Language} from './i18n';
import {InstallApp} from './InstallApp';
import {ConnectionHelp} from './ConnectionHelp';
import type {MobileApi} from './TransferPanel';

export type ServerInfo={name:string;version:string;access:'view-only'|'account-controlled'};
type Session={accountName:string;expiresAt:number;deviceName?:string};
export function MorePage({publicAccess=false,language,session,loadInfo,onError,api,refresh=0,onLogout,logoutBusy=false}:{publicAccess?:boolean;language:Language;session:Session|null;loadInfo:(signal:AbortSignal)=>Promise<ServerInfo>;onError:(error:unknown)=>void;api:MobileApi;refresh?:number;onLogout?:()=>void;logoutBusy?:boolean}){
 const t=translator(language),[info,setInfo]=useState<ServerInfo|null>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 const [deviceName,setDeviceName]=useState(session?.deviceName??'我的手机'),[savingName,setSavingName]=useState(false),[deviceError,setDeviceError]=useState('');
 useEffect(()=>{
  setInfo(null);setFailed(false);if(!session){setBusy(false);return;}
  const abort=new AbortController();setBusy(true);
  void loadInfo(abort.signal).then(value=>{if(!abort.signal.aborted)setInfo(value);}).catch(error=>{if(!abort.signal.aborted){setFailed(true);onError(error);}}).finally(()=>{if(!abort.signal.aborted)setBusy(false);});
  return()=>abort.abort();
 },[session?.expiresAt,loadInfo,onError,refresh,retry]);
 useEffect(()=>{if(session?.deviceName)setDeviceName(session.deviceName);},[session?.deviceName]);
 async function saveDeviceName(event:React.FormEvent){
  event.preventDefault();const name=deviceName.trim();
  if(!name||name.length>40||savingName)return;
  setSavingName(true);setDeviceError('');
  try{
   const result=await api<{deviceName:string}>('/api/session',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceName:name})});
   setDeviceName(result.deviceName);try{localStorage.setItem('lumina.mobile.device-name',result.deviceName);}catch{}
  }catch(error){setDeviceError((error as Error).message);}
  finally{setSavingName(false);}
 }
 return <div className="more-page">
  <section className="more-card" aria-labelledby="connection-title">
   <h2 id="connection-title">{t('连接信息')}</h2>
   <span className={`connection-state${session?' connected':''}`}>{t(session?'已连接电脑':'尚未连接电脑')}</span>
   <dl className="connection-info">
    <div><dt>{t('电脑端版本')}</dt><dd>{info?`${info.name} ${info.version}`:busy?<span role="status">{t('正在读取…')}</span>:failed?<button onClick={()=>setRetry(value=>value+1)}>{t('重试')}</button>:t('连接电脑后显示')}</dd></div>
    <div><dt>{t('访问地址')}</dt><dd>{location.origin}</dd></div>
    <div><dt>{t('连接协议')}</dt><dd>{location.protocol==='https:'?'HTTPS':'HTTP'}</dd></div>
    {session&&<><div><dt>{t('当前账号')}</dt><dd>{session.accountName==='本机图库'?t('本机图库'):session.accountName}</dd></div><div><dt>{t('访问权限')}</dt><dd>{t(info?.access==='account-controlled'?'按账号权限访问':'仅查看')}</dd></div><div><dt>{t('连接有效期')}</dt><dd>{new Date(session.expiresAt).toLocaleString(language)}</dd></div></>}
   </dl>
   <p className="more-note">{t('手机端读取电脑上的图库与缓存，电脑上的 Lumina 需要保持运行。')}</p>
  </section>
  {session&&<section className="more-card">
   <h2>{t('设备名称')}</h2>
   <p>{t('设备名称显示在电脑端的局域网设备列表中。')}</p>
   <form className="device-name-form" onSubmit={saveDeviceName}>
    <label>{t('设备名称')}<input value={deviceName} maxLength={40} onChange={event=>setDeviceName(event.target.value)}/></label>
    <button className="primary" disabled={savingName||!deviceName.trim()}>{t(savingName?'正在保存…':'保存')}</button>
   </form>
   {deviceError&&<p role="alert" className="error">{t(deviceError)}</p>}
  </section>}
  <section className="more-card"><h2>{t('显示与色彩')}</h2><p>{t('预览统一使用 sRGB；原文件保留原有色彩信息。HDR效果取决于屏幕和浏览器。')}</p></section>
  <InstallApp language={language} publicAccess={publicAccess}/>
  {publicAccess?<section className="more-card"><h2>{t('公网访问')}</h2><p>{t('连接时请保持电脑和 HTTPS 代理运行。')}</p></section>:<><CertificateHelp language={language}/><section className="more-card help-card"><ConnectionHelp language={language}/></section></>}
  {session&&onLogout&&<button className="mobile-logout" disabled={logoutBusy} onClick={onLogout}>{t(logoutBusy?'正在退出…':'退出登录')}</button>}
 </div>;
}
