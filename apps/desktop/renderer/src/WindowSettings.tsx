import {useEffect,useState} from 'react';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
export function WindowSettings(){
 const [value,setValue]=useState('ask'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;void window.lumina.native({action:'window-preferences'}).then(result=>{if(active)setValue(result.closeBehavior);}).catch(reason=>{if(active)setError(userErrorMessage(reason));});return()=>{active=false;};},[]);
 return <section className="settings-panel" aria-label={t('窗口与后台运行')}><div className="section-head"><div><h3>{t('窗口与后台运行')}</h3><p>{t('隐藏到系统托盘时保持局域网查看和后台任务运行，暂停界面轮询及媒体预览。')}</p></div></div><label className="language-choice">{t('点击窗口关闭按钮')}<select aria-label={t('点击窗口关闭按钮')} disabled={busy} value={value} onChange={async event=>{const choice=event.target.value;if(busy)return;setBusy(true);setError('');try{const result=await window.lumina.native({action:'set-window-preferences',closeBehavior:choice});setValue(result.closeBehavior);}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}}><option value="ask">{t('每次询问')}</option><option value="tray">{t('隐藏到系统托盘')}</option><option value="quit">{t('退出软件')}</option></select></label><p className="dialog-hint">{t('点击右下角 Lumina 图标可恢复窗口；右键托盘图标可退出软件。退出后手机将无法连接。')}</p>{error&&<p role="alert" className="form-error">{error}</p>}</section>;
}
