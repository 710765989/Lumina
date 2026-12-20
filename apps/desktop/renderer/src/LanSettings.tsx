import {LanWriteSettings} from './LanWriteSettings';
import {useDesktopVisible} from './window-activity';
import {useEffect,useRef,useState} from 'react';
import type {LanStatus} from '@lumina/contracts';
import {ActionButton} from './ActionControls';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
export function LanSettings(){
 const windowVisible=useDesktopVisible();
 const [status,setStatus]=useState<LanStatus>(),[autoStart,setAutoStart]=useState(false),[https,setHttps]=useState(false),[address,setAddress]=useState(''),[port,setPort]=useState('8765'),[account,setAccount]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const mounted=useRef(true),lock=useRef(false),reading=useRef(false),sequence=useRef(0);
 function apply(value:LanStatus){if(!mounted.current)return;setStatus(value);setAutoStart(value.preferences.autoStart);setHttps(value.preferences.https);setAddress(value.preferences.address||value.addresses[0]?.address||'');setPort(String(value.preferences.port));setAccount(value.preferences.accountId||value.accounts[0]?.id||'');}
 async function refresh(){if(reading.current||lock.current)return;const version=++sequence.current;reading.current=true;try{const result=await window.lumina.command({type:'lan.status'});if(version===sequence.current)apply(result);}catch(reason){if(mounted.current&&version===sequence.current)setError(userErrorMessage(reason));}finally{reading.current=false;}}
 useEffect(()=>{mounted.current=true;void refresh();return()=>{mounted.current=false;sequence.current++;};},[]);
 useEffect(()=>{if(!windowVisible||!status?.running&&!status?.starting)return;const timer=setInterval(()=>void refresh(),status.starting?500:5000);return()=>clearInterval(timer);},[status?.running,status?.starting,windowVisible]);
 async function run(command:unknown){if(lock.current)return;const version=++sequence.current;lock.current=true;setBusy(true);setError('');try{const result=await window.lumina.command(command);if(version===sequence.current)apply(result);}catch(reason){if(mounted.current){setAutoStart(status?.preferences.autoStart??false);setHttps(status?.preferences.https??false);setError(userErrorMessage(reason));}}finally{lock.current=false;if(mounted.current)setBusy(false);}}
 const switching=busy||Boolean(status?.starting),addressPresent=Boolean(address)&&(address==='127.0.0.1'||Boolean(status?.addresses.some(row=>row.address===address))),accountPresent=Boolean(account)&&Boolean(status?.accounts.some(row=>row.id===account)),validPort=Number.isInteger(Number(port))&&Number(port)>=1024&&Number(port)<=65535;
 return <section className="settings-panel lan-settings" id="lan-settings">
  <div className="section-head"><div><h3>{t('局域网查看')}</h3><p>{t('手机与电脑连接同一网络，在手机浏览器中查看图库。')}</p></div><span className={`lan-state${status?.running?' is-running':''}`}>{t(!status?'正在读取…':status.running?'服务已开启':status.starting?'正在开启服务…':'服务未开启')}</span></div>
  <p className="dialog-hint">{t('手机按账号权限整理和下载；隐藏内容与保险库不开放。')}<br/>{t('手机支持账号登录：权限由电脑端本地账号控制。')}</p>
  {!status?<p role="status">{t('正在读取…')}</p>:<>
   <div className="lan-config">
    <label>{t('网络地址')}<select aria-label={t('网络地址')} value={address} disabled={switching||status.running} onChange={event=>{setAddress(event.target.value);void run({type:'lan.configure',address:event.target.value});}}>
     {!address&&!status.addresses.length&&<option value="">{t('未找到局域网地址')}</option>}
     {address&&!status.addresses.some(row=>row.address===address)&&<option value={address} disabled={address!=='127.0.0.1'}>{address==='127.0.0.1'?address:t('上次地址 {0}（当前不可用）',[address])}</option>}
     {status.addresses.map(row=><option key={row.address} value={row.address}>{row.name} · {row.address}</option>)}
    </select></label>
    <label>{t('端口')}<input aria-label={t('端口')} inputMode="numeric" type="number" min={1024} max={65535} value={port} disabled={switching||status.running} onChange={event=>setPort(event.target.value)}/></label>
    <ActionButton className={status.running?'ghost':'primary'} permission="admin" disabled={switching||!status.running&&(!addressPresent||!accountPresent||!validPort)} onClick={()=>run(status.running?{type:'lan.stop'}:{type:'lan.start',address,port:Number(port),accountId:account,https})}>{t(status.running?'关闭局域网查看':'开启局域网查看')}</ActionButton>
   </div>
   <div className="lan-pair-controls"><label>{t('授权查看范围')}<select aria-label={t('授权查看范围')} disabled={switching} value={account} onChange={event=>{setAccount(event.target.value);void run({type:'lan.configure',accountId:event.target.value});}}>
    {!accountPresent&&<option value={account} disabled>{t(account?'上次授权账号已不可用，请重新选择':'请选择授权查看范围')}</option>}
    {status.accounts.map(row=><option key={row.id} value={row.id}>{row.id==='local'?t('本机图库'):row.name}{row.id!=='local'?' · '+t('允许账号登录'):''}</option>)}
   </select></label>{status.running&&<ActionButton className="primary" permission="admin" disabled={switching||!accountPresent} onClick={()=>run({type:'lan.pair',accountId:account})}>{t('生成配对码')}</ActionButton>}</div>
   <div className="lan-https-option"><label className="check-label"><input type="checkbox" aria-label={t('使用 HTTPS 加密连接')} checked={https} disabled={switching||status.running} onChange={event=>{setHttps(event.target.checked);void run({type:'lan.configure',https:event.target.checked});}}/><span>{t('使用 HTTPS 加密连接')}</span></label><p className="dialog-hint">{t('首次使用时，手机需要安装并信任本机证书。请先关闭服务再切换连接方式。')}</p></div>
   <div className="lan-auto-start"><label><input type="checkbox" aria-label={t('启动时自动开启局域网查看')} checked={autoStart} disabled={switching||!status.preferences.autoStart&&(!addressPresent||!accountPresent||!validPort)} onChange={event=>{setAutoStart(event.target.checked);void run(event.target.checked?{type:'lan.configure',autoStart:true,address,port:Number(port),accountId:account,https}:{type:'lan.configure',autoStart:false});}}/><span>{t('启动时自动开启局域网查看')}</span></label><p className="dialog-hint">{t('记住上次选择的网络地址、端口和授权范围。开启后，下次启动软件时自动使用这些设置；配对码仍需手动生成。')}</p></div>
   {status.startupError&&<p className="form-error" role="alert">{t('自动开启未成功：{0}',[userErrorMessage(status.startupError)])}</p>}
   {status.running&&<>
    <div className="lan-address"><span>{t('在手机浏览器打开')}</span><code>{status.url}</code><small>{t('如果无法连接，请检查是否处于同一网络，并在 Windows 防火墙中允许 Lumina 通过专用网络。')}<br/>{t('手机使用 VPN／代理时，请启用绕过局域网，或将此电脑 IP 设置为直连。Lumina 无法修改手机的代理路由。')}</small></div>
    {status.certificate&&<div className="lan-https-guide"><h4>{t('手机 HTTPS 设置')}</h4><p>{t('在手机打开下方设置地址，下载证书并按指引安装。该 HTTP 地址仅提供公开证书与说明，不提供登录或图库。')}</p><code>{status.certificate.setupUrl}</code><p>{t('CA 证书 SHA-256 指纹')}</p><code className="lan-fingerprint">{status.certificate.fingerprint}</code><p className="dialog-hint">{t('信任前请核对手机与此处指纹一致。私钥仅保留在电脑上，不会随证书导出。')}</p><p className="dialog-hint">{t('电脑 IP 变化后重新开启服务会更新服务证书，手机已信任的根证书继续使用。')}</p><ActionButton className="ghost" permission="admin" disabled={switching} onClick={async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await window.lumina.native({action:'export-lan-certificate'});}catch(reason){setError(userErrorMessage(reason));}finally{lock.current=false;if(mounted.current)setBusy(false);}}}>{t('导出手机信任证书')}</ActionButton></div>}
    <div className="lan-pair"><p className="dialog-hint">{t('配对账号后，手机只能查看该账号有权访问的相册。也可以在手机端直接登录已启用的本地账号；桌面账号登录状态保持不变。')}</p>{status.pairing&&<div className="lan-code"><span>{t('一次性配对码')}</span><strong>{status.pairing.code}</strong><small>{status.pairing.accountName==='本机图库'?t('本机图库'):status.pairing.accountName} · {t('有效期至 {0}',[new Date(status.pairing.expiresAt).toLocaleTimeString()])}</small><small>{t('配对码 5 分钟内有效，使用一次即失效。连接有效期为 8 小时，可随时断开设备。')}</small></div>}</div>
    <div className="lan-devices"><h4>{t('已连接设备')} <small>{status.devices.length} / 8</small></h4>{status.devices.length?status.devices.map(device=><div className="lan-device" key={device.id}><div><strong>{device.name}</strong><small>{device.accountName==='本机图库'?t('本机图库'):device.accountName} · {device.address}</small></div><ActionButton className="ghost" permission="admin" disabled={switching} onClick={()=>run({type:'lan.revoke',id:device.id})}>{t('断开设备')}</ActionButton></div>):<p className="dialog-hint">{t('暂无已连接设备')}</p>}</div>
   </>}
  </>}<LanWriteSettings/>{error&&<p className="form-error" role="alert">{error}</p>}
 </section>;
}
