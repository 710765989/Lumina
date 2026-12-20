import {useEffect,useRef,useState} from 'react';
import {publicOriginSchema,type PublicAccessPreferences,type PublicAccessStatus} from '@lumina/contracts';
import {ActionButton} from './ActionControls';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
import {useDesktopVisible} from './window-activity';

export function PublicAccessSettings(){
 const [state,setState]=useState<PublicAccessStatus>(),[draft,setDraft]=useState<PublicAccessPreferences>();
 const [secret,setSecret]=useState(''),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const visible=useDesktopVisible(),sequence=useRef(0),lock=useRef(false);
 useEffect(()=>{
  if(!visible){setSecret('');return;}
  let pending=false;
  async function read(){
   if(lock.current||pending)return;
   pending=true;
   const token=++sequence.current;
   try{
    const status:PublicAccessStatus=await window.lumina.command({type:'lan.publicStatus'});
    if(token!==sequence.current)return;
    setState(status);setDraft(old=>old??status.preferences);
   }catch(e){if(token===sequence.current)setError(userErrorMessage(e));}finally{pending=false;}
  }
  void read();
  const timer=state?.running||state?.starting?setInterval(read,5000):undefined;
  return()=>{sequence.current++;clearInterval(timer);};
 },[visible,state?.running,state?.starting]);
 if(!state||!draft)return <p role="status">{error||t('正在读取…')}</p>;
 const locked=busy||state.running||state.starting;
 const ready=state.accountsEnabled&&state.hasSecret;
 const parsed=publicOriginSchema.safeParse(draft.origin);
 const validPort=Number.isInteger(draft.port)&&draft.port>=1024&&draft.port<=65535;
 const invalid=draft.origin&&!parsed.success?t('请输入完整的 HTTPS 公网域名，不包含路径、参数或账号信息'):!validPort?t('端口范围为 1024 至 65535'):'';
 const change=(value:Partial<PublicAccessPreferences>)=>{setDraft({...draft,...value});setError('');setNotice('');setConfirm(false);};
 async function run(action:'save'|'start'|'stop'|'rotate'|'disconnect',id?:string){
  if(!draft||lock.current)return;
  sequence.current++;lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   if(action==='rotate'){
    const result=await window.lumina.command({type:'lan.publicRotateSecret'});
    setSecret(result.secret);setState(result.status);setConfirm(false);return;
   }
   if(action==='start'||action==='save'){
    const saved=await window.lumina.command({type:'lan.publicConfigure',...draft});
    setDraft(saved.preferences);setState(saved);
    if(action==='save'){setNotice(t('公网设置已保存'));return;}
   }
   const result:PublicAccessStatus=await window.lumina.command({type:action==='start'?'lan.publicStart':action==='stop'?'lan.publicStop':'lan.publicDisconnect',id});
   setState(result);setDraft(result.preferences);setSecret('');setConfirm(false);
  }catch(e){setError(userErrorMessage(e));}finally{lock.current=false;setBusy(false);}
 }
 async function copy(value:string){
  try{await navigator.clipboard.writeText(value);setNotice(t('已复制'));}catch{setError(t('请选中文字后手动复制'));}
 }
 const options=[
  ['autoStart','启动时自动开启公网访问'],['allowEdits','允许编辑和移入回收站'],
  ['allowUploads','允许上传和审核'],['allowShares','允许公网口令分享']
 ] as const;
 return <section className="settings-panel public-access">
  <div className="public-line"><strong>{t(state.running?'本机代理入口已开启':state.starting?'正在开启服务…':'本机代理入口未开启')}</strong>
   {state.running&&<ActionButton className="ghost" disabled={busy} onClick={()=>run('stop')}>{t('关闭公网访问')}</ActionButton>}
  </div>
  <p className="dialog-hint">{t('需要自有 HTTPS 域名和同机反向代理或隧道。开启后请用手机流量验证外网连接。')}</p>
  {!state.accountsEnabled&&<p role="status">{t('请先在账号管理中启用账号登录。')}</p>}
  <div className="public-fields">
   <label>{t('公网地址')}<input type="url" disabled={locked} value={draft.origin} placeholder="https://photos.example.com" onChange={e=>change({origin:e.target.value})}/></label>
   <label>{t('本机后端端口')}<input type="number" min={1024} max={65535} disabled={locked} value={draft.port||''} onChange={e=>change({port:Number(e.target.value)})}/></label>
  </div>
  {invalid&&<p role="alert" className="form-error">{invalid}</p>}
  <div className="public-options">{options.map(([key,label])=><label className="check-label" key={key}>
   <input type="checkbox" disabled={locked||!state.accountsEnabled||key==='autoStart'&&!ready} checked={draft[key]} onChange={e=>change({[key]:e.target.checked})}/>{t(label)}
  </label>)}</div>
  <p className="dialog-hint">{t('浏览和下载遵循账号权限。上传与局域网共用目录和审核设置。隐藏内容和保险库不可访问。')}</p>
  <div className="public-setup">
   <div className="public-line"><strong>{t('反向代理设置')}</strong>
    {!locked&&!confirm&&<ActionButton className="ghost" disabled={!state.accountsEnabled} onClick={()=>state.hasSecret?setConfirm(true):run('rotate')}>{t(state.hasSecret?'更换代理密钥':'生成代理密钥')}</ActionButton>}
   </div>
   <code>http://127.0.0.1:{validPort?draft.port:'…'}</code>
   <p>{t('将域名根路径转发至上方地址。保留原始 Host 和 Origin，由代理覆盖写入 X-Lumina-Proxy-Key。')}</p>
   {confirm&&<div role="alert"><p>{t('更换后需更新代理，原公网分享与记住的登录将失效。')}</p><div className="public-line">
    <ActionButton className="ghost" disabled={busy} onClick={()=>setConfirm(false)}>{t('取消')}</ActionButton>
    <ActionButton className="primary" disabled={busy} onClick={()=>run('rotate')}>{t('确认更换')}</ActionButton></div></div>}
   {secret?<><p>{t('密钥仅显示一次。请保存到代理配置，勿发送给访客。')}</p>
    <input readOnly aria-label={t('代理密钥')} value={secret} onFocus={e=>e.target.select()}/>
    <div className="public-line"><ActionButton className="ghost" onClick={()=>copy(secret)}>{t('复制密钥')}</ActionButton>
    <ActionButton className="ghost" onClick={()=>setSecret('')}>{t('隐藏密钥')}</ActionButton></div></>:state.hasSecret&&<small>{t('已生成代理密钥')}</small>}
  </div>
  {state.running?<><div className="public-line"><code>{state.preferences.origin}</code><ActionButton className="ghost" onClick={()=>copy(state.preferences.origin)}>{t('复制公网地址')}</ActionButton></div>
   <strong>{t('已连接设备')} · {state.devices.length}</strong>
   {state.devices.map(device=><div className="public-line" key={device.id}><span>{device.accountName} · {device.name}</span>
    <ActionButton className="ghost" disabled={busy} onClick={()=>run('disconnect',device.id)}>{t('断开设备')}</ActionButton></div>)}</>:
   <div className="public-line public-actions"><ActionButton className="ghost" disabled={locked||Boolean(invalid)||!state.accountsEnabled} onClick={()=>run('save')}>{t('保存设置')}</ActionButton>
   <ActionButton className="primary" disabled={locked||!ready||!parsed.success||!validPort||confirm} onClick={()=>run('start')}>{t('保存并开启公网访问')}</ActionButton></div>}
  {(error||state.startupError)&&<p className="form-error" role="alert">{error||t(state.startupError!)}</p>}
  {notice&&<small role="status">{notice}</small>}
 </section>;
}
