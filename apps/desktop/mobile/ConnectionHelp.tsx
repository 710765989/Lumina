import React,{useEffect,useRef,useState} from 'react';
import {translator,type Language} from './i18n';
import {connectionTimings} from './connection-timings';

// A web page cannot change the phone's routing or VPN rules. Measure only an
// inexpensive LAN round trip, and never infer the presence of a VPN from it.
export function ConnectionHelp({language}:{language:Language}){
 const [timings,setTimings]=useState(connectionTimings);
 useEffect(()=>{const changed=()=>setTimings(connectionTimings());addEventListener('lumina-mobile-connection-timing',changed);return()=>removeEventListener('lumina-mobile-connection-timing',changed);},[]);
 const t=translator(language),[result,setResult]=useState<string|null>(null),[busy,setBusy]=useState(false),request=useRef<AbortController>();
 useEffect(()=>()=>request.current?.abort(),[]);
 async function check(){
  if(request.current)return;
  const abort=new AbortController();request.current=abort;setBusy(true);setResult(null);
  const timer=setTimeout(()=>abort.abort(),5000),started=performance.now();
  try{
   const response=await fetch('/api/ping',{cache:'no-store',credentials:'same-origin',signal:abort.signal});
   if(!response.ok||(await response.json()).ok!==true)throw Error('Connection failed');
   const elapsed=Math.round(performance.now()-started);
   setResult(t('连接耗时：{0} 毫秒',[elapsed])+' '+t(elapsed>=800?'连接较慢，请检查 Wi-Fi 和 VPN／代理的局域网直连设置。':'电脑连接正常。此检测不能判断是否经过 VPN／代理。'));
  }catch{if(request.current===abort)setResult(t('连接未响应，请检查同一 Wi-Fi、电脑服务以及 VPN／代理的局域网直连设置。'));}
  finally{clearTimeout(timer);if(request.current===abort){request.current=undefined;setBusy(false);}}
 }
 return <details className="connection-help"><summary>{t('连接帮助')}</summary><p>{t('局域网访问不需要代理。若手机开启 VPN／代理，请启用“绕过局域网”或“允许访问本地网络”，也可将地址栏中的电脑 IP 设为直连。具体名称以客户端为准。')}</p><p>{t('Clash Meta：使用规则模式，将这条直连规则放在代理规则之前，重新连接后刷新页面。')}</p><code className="direct-rule">IP-CIDR,{location.hostname}/32,DIRECT,no-resolve</code><p>{t('网页无法替你修改手机的 VPN 设置。修改后刷新页面；仍异常时可暂时关闭 VPN 再对比。')}</p><button type="button" disabled={busy} onClick={()=>void check()}>{t(busy?'正在检测…':'检测连接')}</button>{result&&<p role="status">{result}</p>}{timings.length>0&&<><p>{t('最近读取耗时（请求总耗时包含网络和浏览器等待）')}</p><table className="connection-timings"><thead><tr><th>{t('内容')}</th><th>{t('请求总耗时')}</th><th>{t('电脑处理')}</th><th>{t('接收量')}</th></tr></thead><tbody>{timings.map(row=><tr key={row.kind}><td>{t(row.kind)}</td><td>{row.totalMs} ms</td><td>{row.serverMs??'—'} ms</td><td>{Math.round(row.bytes/1024)} KB</td></tr>)}</tbody></table></>}</details>;
}
