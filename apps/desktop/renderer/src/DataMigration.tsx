import {useEffect,useState} from 'react';
import {ActionButton} from './ActionControls';
import {MigrationConfirm,MigrationPath,type MigrationPlan} from './MigrationDialogs';
import {bytesText} from './media-types';
import {t} from './i18n';
import {userErrorMessage} from './user-error';

type State={database:string;bytes:number;pending:{target:string;keep:boolean}|null;result:{ok:boolean;previous?:string;error?:string}|null};
type Preview=MigrationPlan&{free:number};

export function DataMigration({openCache,openVault}:{openCache:()=>void;openVault:()=>void}){
 const [state,setState]=useState<State>(),[plan,setPlan]=useState<Preview>(),[keep,setKeep]=useState(true);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  void window.lumina.command({type:'database.status'}).then(value=>{if(active)setState(value);})
   .catch(e=>{if(active)setError(userErrorMessage(e));});
  return()=>{active=false;};
 },[]);
 async function run(action:'choose'|'cancel'|'restart'){
  setError('');setBusy(true);
  try{
   if(action==='choose'){
    const directory=await window.lumina.pickFolder();
    if(directory)setPlan(await window.lumina.command({type:'database.preview',directory}));
   }else if(action==='cancel')setState(await window.lumina.command({type:'database.cancel'}));
   else await window.lumina.native({action:'restart-for-migration'});
  }catch(e){setError(userErrorMessage(e));}finally{setBusy(false);}
 }
 const pending=state?.pending;
 return <section className="settings-panel migration-panel" aria-label={t('数据迁移')}>
  <MigrationPath label={t('当前数据库路径')} path={state?.database??''}>
   {!pending&&<ActionButton className="ghost" disabled={!state||busy||Boolean(plan)} onClick={()=>run('choose')}>{busy?t('正在核对…'):t('迁移数据库')}</ActionButton>}
  </MigrationPath>
  <p className="dialog-hint">{t('包含索引、标签、相册、账号和设置。迁移不会移动照片、视频、媒体缓存或保险库文件。')}</p>
  {state&&<p className="dialog-hint">{t('数据库大小')} · {bytesText(state.bytes)}</p>}
  {pending?<div className="migration-pending">
   <MigrationPath label={t('下次启动时迁移到')} path={pending.target}/>
   <p className="dialog-hint">{t(pending.keep?'校验成功后切换，并保留原库备份。':'校验成功后切换，并删除原数据库。')} {t('迁移期间请勿退出 Lumina 或断开磁盘。')}</p>
   <div className="section-actions"><ActionButton className="ghost" disabled={busy} onClick={()=>run('cancel')}>{t('取消迁移')}</ActionButton>
    <ActionButton className="primary" disabled={busy} onClick={()=>run('restart')}>{t('重启并迁移')}</ActionButton></div>
  </div>:state?.result&&<div role="status" className={state.result.ok?'archive-path':'form-error'}>
   {state.result.ok?t('数据库迁移已完成。'):t('迁移未完成，仍使用原数据库。')+' '+userErrorMessage(state.result.error)}
   {state.result.previous&&<div>{t('原库副本')} · {state.result.previous}</div>}
  </div>}
  {error&&<p role="alert" className="form-error">{error}</p>}
  <div className="migration-row migration-links">
   <span>{t('其他存储位置')}</span>
   <div className="section-actions"><ActionButton className="ghost" onClick={openCache}>{t('缓存设置')}</ActionButton>
    <ActionButton className="ghost" onClick={openVault}>{t('保险库存储目录')}</ActionButton></div>
  </div>
  {plan&&<MigrationConfirm title={t('迁移数据库')} plan={plan} confirmLabel={t('安排迁移')} onClose={()=>setPlan(undefined)}
   description={t('下次启动时复制并校验。目标可用空间 {0}。',[bytesText(plan.free)])}
   onConfirm={async()=>{setState(await window.lumina.command({type:'database.schedule',token:plan.token,keep,confirm:true}));}}>
   <label className="check-label"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>{t('在原目录保留数据库备份')}</label>
  </MigrationConfirm>}
 </section>;
}
