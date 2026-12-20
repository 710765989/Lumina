import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {sameCapabilities,type Capabilities,type PermissionProfile} from '@lumina/contracts';
import {ActionButton,ActionForm} from './ActionControls';
import {LibraryConfirmDialog} from './LibraryDialogs';
import {useModalEscape} from './useModalEscape';
import {t} from './i18n';
import {userErrorMessage} from './user-error';

export const permissionLabels:Record<keyof Capabilities,string>={upload:'手机上传',editMetadata:'编辑显示名称与属性',editTags:'编辑媒体标签',editAlbums:'创建相册与调整成员',deleteMedia:'删除媒体',download:'下载原件',export:'导出原件',copy:'复制与拖出媒体',manageHiddenTags:'管理隐藏标签',manageHiddenMedia:'管理隐藏图库',manageHiddenDirectories:'管理隐藏目录'};
export const hiddenPermissionKeys=['manageHiddenTags','manageHiddenMedia','manageHiddenDirectories'] as const;
export function PermissionProfiles({permissions,profileId,disabled,onChoose}:{permissions:Capabilities;profileId?:string|null;disabled:boolean;onChoose:(permissions:Capabilities,id:string|null)=>void}){
 const [profiles,setProfiles]=useState<PermissionProfile[]>([]),[editor,setEditor]=useState<PermissionProfile|'create'|null>(null),[deleting,setDeleting]=useState<PermissionProfile|null>(null),[error,setError]=useState('');
 async function refresh(){const result=await window.lumina.command({type:'security.profiles'});setProfiles(result.items);}
 useEffect(()=>{void refresh().catch(reason=>setError(userErrorMessage(reason)));},[]);
 const saved=profiles.find(profile=>profile.id===profileId&&sameCapabilities(profile.permissions,permissions));
 const active=disabled?null:saved??profiles.find(profile=>profile.builtIn&&sameCapabilities(profile.permissions,permissions));
 return <div className="permission-profiles"><div className="permission-profiles-heading"><strong>{t('权限方案')}</strong><ActionButton type="button" className="ghost" disabled={disabled} onClick={()=>setEditor('create')}>{t('+ 新增方案')}</ActionButton></div><div className="permission-profile-list" role="group" aria-label={t('权限方案')}>
 {profiles.map(profile=><div key={profile.id} className={`permission-profile${active?.id===profile.id?' is-selected':''}`} data-profile-id={profile.id}><ActionButton type="button" className="permission-profile-select" disabled={disabled} aria-pressed={active?.id===profile.id} onClick={()=>onChoose({...profile.permissions},profile.id)}><span>{profile.builtIn?t(profile.name):profile.name}</span>{active?.id===profile.id&&<span aria-hidden="true">✓</span>}</ActionButton><ActionButton type="button" className="permission-profile-edit" disabled={disabled} aria-label={profile.builtIn?t('以预设「{0}」新建方案',[t(profile.name)]):t('编辑方案「{0}」',[profile.name])} title={profile.builtIn?t('复制预设并编辑'):t('编辑方案')} onClick={()=>setEditor(profile)}>✎</ActionButton>{!profile.builtIn&&<ActionButton type="button" className="permission-profile-edit" disabled={disabled} aria-label={t('删除方案「{0}」',[profile.name])} title={t('删除方案')} onClick={()=>setDeleting(profile)}>×</ActionButton>}</div>)}
 </div><p className="dialog-hint">{disabled?t('管理员拥有全部权限，权限方案适用于普通账号。'):active?t('当前方案：{0}',[active.builtIn?t(active.name):active.name]):t('当前为自定义权限，可保存为新方案。')}</p><p className="dialog-hint">{t('选择方案后点击“保存账号与权限”才对所选账号生效；编辑或删除方案不会自动改变已有账号权限。')}</p>{error&&<p role="alert" className="form-error">{error}</p>}
 {editor&&createPortal(<ProfileEditor initial={editor==='create'?null:editor} current={permissions} onClose={()=>setEditor(null)} onSaved={async profile=>{await refresh();onChoose({...profile.permissions},profile.id);}}/>,document.body)}
 {deleting&&createPortal(<LibraryConfirmDialog title={t('删除权限方案')} description={t('删除方案「{0}」？已分配给账号的权限保留。',[deleting.name])} onClose={()=>setDeleting(null)} onConfirm={async()=>{await window.lumina.command({type:'security.deleteProfile',id:deleting.id});await refresh();if(profileId===deleting.id)onChoose({...permissions},null);}}/>,document.body)}
 </div>;
}

function ProfileEditor({initial,current,onClose,onSaved}:{initial:PermissionProfile|null;current:Capabilities;onClose:()=>void;onSaved:(profile:PermissionProfile)=>Promise<void>}){
 const [name,setName]=useState(initial&&!initial.builtIn?initial.name:''),[permissions,setPermissions]=useState({...(initial?.permissions??current)}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const title=initial&&!initial.builtIn?t('编辑权限方案'):t('新增权限方案'),ref=useModalEscape<HTMLFormElement>(onClose,busy);
 return <div className="dialog-backdrop" onClick={()=>{if(!busy)onClose();}}><ActionForm ref={ref} className="tag-dialog library-form permission-profile-dialog" role="dialog" aria-modal="true" aria-label={title} onClick={event=>event.stopPropagation()} onSubmit={async event=>{event.preventDefault();event.stopPropagation();if(busy||!name.trim())return;setBusy(true);setError('');try{const profile=await window.lumina.command({type:'security.saveProfile',id:initial&&!initial.builtIn?initial.id:undefined,name,permissions});await onSaved(profile);onClose();}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}}>
 <div className="dialog-head"><strong>{title}</strong></div><div className="library-fields"><label>{t('方案名称')}<input autoFocus maxLength={40} value={name} disabled={busy} onChange={event=>setName(event.target.value)}/></label>{initial?.builtIn&&<p className="dialog-hint">{t('以内置预设为起点创建新方案，原预设保持不变。')}</p>}<div className="capability-grid">{Object.entries(permissionLabels).map(([key,label])=><label className="check-label" key={key}><input type="checkbox" disabled={busy} checked={permissions[key as keyof Capabilities]} onChange={event=>setPermissions({...permissions,[key]:event.target.checked})}/>{t(label)}</label>)}</div><p className="dialog-hint">{t('复制与拖出同时受下载和导出权限约束；任一关闭都会禁止交付。')}</p>{error&&<p className="form-error" role="alert">{error}</p>}</div><div className="dialog-footer library-dialog-actions"><ActionButton type="button" className="ghost" disabled={busy} onClick={onClose}>{t('取消')}</ActionButton><ActionButton className="primary" disabled={busy||!name.trim()}>{t('保存方案')}</ActionButton></div>
 </ActionForm></div>;
}
