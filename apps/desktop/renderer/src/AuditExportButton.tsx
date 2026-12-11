import {recoveryCommand,queueRecovery} from './recovery-command';
import {useState} from 'react';
import {ActionButton} from './ActionControls';
import {userErrorMessage} from './user-error';
import {t} from './i18n';
export function AuditExportButton({query='',result='',recoveryCode}:{query?:string;result?:string;recoveryCode?:string}){
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('');
 return <span className="audit-export-control"><details><summary>{t('导出时间范围')}</summary><label>{t('开始日期')}<input type="date" value={from} onChange={event=>setFrom(event.target.value)}/></label><label>{t('结束日期')}<input type="date" value={to} onChange={event=>setTo(event.target.value)}/></label></details><ActionButton type="button" className="ghost" onClick={async()=>{setError('');try{const directory=recoveryCode?await queueRecovery(()=>window.lumina.pickRecoveryFolder(recoveryCode)):await window.lumina.pickFolder();if(!directory)return;const value=await recoveryCommand({type:'audit.export',directory,query,result,recoveryCode,from:from?new Date(from+'T00:00:00').toISOString():undefined,to:to?new Date(to+'T23:59:59.999').toISOString():undefined});setMessage(t('已导出 {0} 条审计记录到：{1}',[value.count,value.directory]));}catch(reason){setError(userErrorMessage(reason));}}}>{t('导出审计记录')}</ActionButton>{error&&<small role="alert">{error}</small>}{message&&<small role="status">{message}</small>}</span>;
}

