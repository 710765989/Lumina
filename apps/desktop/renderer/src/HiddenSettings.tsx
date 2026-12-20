import {CollapsibleSetting} from './CollapsibleSetting';
import {announceFirstHide} from './HiddenNotice';
import {useEffect,useRef,useState} from 'react';
import {ActionButton} from './ActionControls';
import {allowed,useSecurity} from './security-state';
import {HiddenTagsDialog} from './TagManagement';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
import {useModalEscape} from './useModalEscape';
export function HiddenSettings({onOpenHidden,onChanged}:{onOpenHidden:()=>void;onChanged:()=>Promise<void>}){
 useSecurity();const [tags,setTags]=useState(false),[directories,setDirectories]=useState(false);
 if(!(['manageHiddenMedia','manageHiddenTags','manageHiddenDirectories'] as const).some(key=>allowed(key)))return null;
 return <CollapsibleSetting id="account-hidden" title="隐藏图库"><section className="settings-panel hidden-library-entry"><div className="section-head"><div><h3>{t('隐藏图库')}</h3><p>{t('集中管理隐藏媒体、标签和目录；隐藏不会加密原文件。')}</p></div><div className="section-actions">{allowed('manageHiddenMedia')&&<ActionButton className="ghost" onClick={onOpenHidden}>{t('打开隐藏图库')}</ActionButton>}{allowed('manageHiddenTags')&&<ActionButton className="ghost" onClick={()=>setTags(true)}>{t('管理隐藏标签')}</ActionButton>}{allowed('manageHiddenDirectories')&&<ActionButton className="ghost" onClick={()=>setDirectories(true)}>{t('管理隐藏目录')}</ActionButton>}</div></div>{tags&&<HiddenTagsDialog onClose={()=>setTags(false)} onChanged={onChanged}/>}{directories&&<HiddenDirectoriesDialog onClose={()=>setDirectories(false)} onChanged={onChanged}/>}</section></CollapsibleSetting>;
}
type Root={id:string;label:string;absolutePath:string;enabled:boolean;hidden?:boolean};
function HiddenDirectoriesDialog({onClose,onChanged}:{onClose:()=>void;onChanged:()=>Promise<void>}){
 const [roots,setRoots]=useState<Root[]>([]),[query,setQuery]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[pending,setPending]=useState<Set<string>>(new Set());const locks=useRef(new Set<string>()),ref=useModalEscape<HTMLElement>(onClose);
 useEffect(()=>{let valid=true;void window.lumina.command({type:'roots.hiddenList'}).then(rows=>{if(valid)setRoots(rows);}).catch(reason=>{if(valid)setError(userErrorMessage(reason));}).finally(()=>{if(valid)setLoading(false);});return()=>{valid=false;};},[]);
 async function toggle(root:Root){if(locks.current.has(root.id))return;locks.current.add(root.id);setPending(new Set(locks.current));setError('');try{await window.lumina.command({type:'roots.setHidden',id:root.id,hidden:!root.hidden});if(!root.hidden)announceFirstHide();setRoots(rows=>rows.map(row=>row.id===root.id?{...row,hidden:!root.hidden}:row));void onChanged().catch(reason=>window.dispatchEvent(new CustomEvent('lumina-action-error',{detail:userErrorMessage(reason)})));}catch(reason){setError(userErrorMessage(reason));}finally{locks.current.delete(root.id);setPending(new Set(locks.current));}}
 const rows=roots.filter(root=>`${root.label} ${root.absolutePath}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <div className="dialog-backdrop"><section ref={ref} className="tag-dialog library-form" role="dialog" aria-modal="true" aria-label={t('管理隐藏目录')}><div className="dialog-head"><strong>{t('管理隐藏目录')}</strong><ActionButton className="ghost" onClick={onClose}>{t('关闭')}</ActionButton></div><div className="library-fields"><p className="dialog-hint">{t('隐藏目录及其子目录中的媒体，新增文件也会继承；目录继续索引，停用状态不变。取消隐藏目录后，其他隐藏规则仍保留。')}</p><input type="search" aria-label={t('搜索图库目录')} placeholder={t('搜索图库目录')} value={query} onChange={event=>setQuery(event.target.value)}/>{rows.map(root=><div className="hidden-tag-row" key={root.id} data-hidden-root-id={root.id}><span><strong>{root.label}</strong><small className="hidden-directory-path">{root.absolutePath}</small>{!root.enabled&&<small>{t('停用中')}</small>}</span><ActionButton className="ghost" disabled={pending.has(root.id)} onClick={()=>toggle(root)}>{root.hidden?t('取消隐藏目录'):t('隐藏目录')}</ActionButton></div>)}{!rows.length&&<p role="status" className="dialog-hint">{loading?t('正在读取…'):t('没有匹配的目录')}</p>}{error&&<p className="form-error" role="alert">{error}</p>}</div></section></div>;
}
