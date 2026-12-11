import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {t,translateMessage} from './i18n';
import {ActionButton} from './ActionControls';
import {useModalEscape} from './useModalEscape';
import {userErrorMessage} from './user-error';
import {allowed} from './security-state';

type Preview={albums:{id:string;name:string;parentId:string|null}[];total:number;mediaCount:number;revision:string};
type LoadedPreview=Preview & {scope:string;includesMedia:boolean};
export function AlbumDeleteDialog({id,onClose,onDeleted,onDeleteJobStarted}:{id:string;onClose:()=>void;onDeleted:(ids:string[])=>Promise<void>;onDeleteJobStarted?:(id:string)=>void}){
 const [preview,setPreview]=useState<LoadedPreview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[deleteMedia,setDeleteMedia]=useState(false),[epoch,setEpoch]=useState(0);
 const ref=useModalEscape<HTMLElement>(onClose,busy),descriptionId=useId(),confirm=useRef<HTMLButtonElement>(null),focused=useRef('');
 const scope=JSON.stringify([id,epoch]);
 // Keep the album list mounted and share pending requests when the option is
 // toggled quickly. Only an explicit refresh discards the confirmation snapshot.
 const requests=useMemo(()=>new Map<boolean,Promise<Preview>>(),[scope]);
 useEffect(()=>{
  let valid=true;setError('');let work=requests.get(deleteMedia);
  if(!work){work=window.lumina.command({type:'albums.deletePreview',id,deleteMedia});requests.set(deleteMedia,work!);}
  void work!.then(result=>{if(valid)setPreview({...result,scope,includesMedia:deleteMedia});}).catch(reason=>{if(valid)setError(userErrorMessage(reason));});
  return()=>{valid=false;};
 },[id,scope,requests,deleteMedia]);
 const current=preview?.scope===scope?preview:null,ready=Boolean(current&&current.includesMedia===deleteMedia),root=current?.albums.find(album=>album.id===id);
 useEffect(()=>{if(ready&&root&&!busy&&focused.current!==scope){focused.current=scope;confirm.current?.focus();}},[ready,root,busy,scope]);
 return <div className="dialog-backdrop" onClick={()=>{if(!busy)onClose();}}><section ref={ref} className="tag-dialog album-delete-dialog" role="dialog" aria-modal="true" aria-label={t('删除相册')} onClick={event=>event.stopPropagation()}>
  <div className="dialog-head"><strong>{t('删除相册')}</strong><ActionButton className="icon-button" disabled={busy} aria-label={t('关闭')} onClick={onClose}>×</ActionButton></div>
  <div className="library-fields album-delete-body">
   {root?<>
    <p className="album-delete-summary">{t('将删除「{0}」及其全部下级相册，共 {1} 个。',[root.name,current!.total])}</p>
    {current!.total>1&&<div className="album-delete-list">{current!.albums.map(album=><div key={album.id}>{album.id===id?'▱ ':'↳ '}{album.name}</div>)}</div>}
    {allowed('deleteMedia')?<div className={`album-delete-options${deleteMedia?' is-selected':''}`}>
     <label className="album-delete-media-option"><input type="checkbox" checked={deleteMedia} disabled={busy} aria-describedby={descriptionId} onChange={event=>{setError('');setDeleteMedia(event.target.checked);}}/><span>{t('删除相册内所有媒体')}</span></label>
     <p id={descriptionId} className={`album-delete-explanation${deleteMedia?' album-delete-warning':''}`} aria-live="polite">{deleteMedia?(ready?t('将把 {0} 项媒体移入软件回收站；共享媒体也会受影响。',[current!.mediaCount]):t('正在统计媒体…')):t('只删除以上相册和相册关系，不删除原照片、视频或标签。')}</p>
    </div>:<p className="dialog-hint">{t('只删除以上相册和相册关系，不删除原照片、视频或标签。')}</p>}
    <p className="dialog-hint album-delete-retained">{t('独立创建的相册会保留，即使使用相同目录或媒体。')}</p>
   </>:!error&&<p role="status">{ready?t('相册不存在'):t('正在读取删除范围…')}</p>}
   {error&&<p className="form-error" role="alert">{translateMessage(error)}</p>}
  </div>
  <div className="dialog-footer library-dialog-actions"><ActionButton className="ghost" disabled={busy} onClick={onClose}>{t('取消')}</ActionButton>{error&&<ActionButton className="ghost" disabled={busy} onClick={()=>{setError('');setEpoch(value=>value+1);}}>{t('刷新删除范围')}</ActionButton>}<ActionButton ref={confirm} className="primary" disabled={busy||!ready||!root||Boolean(error)} onClick={async()=>{if(!current||!ready||!root||busy)return;setBusy(true);setError('');try{const result=await window.lumina.command({type:'albums.delete',id,revision:current.revision,deleteMedia});if(result.jobId)onDeleteJobStarted?.(result.jobId);onClose();void onDeleted(result.deletedIds).catch(reason=>window.dispatchEvent(new CustomEvent('lumina-action-error',{detail:userErrorMessage(reason)})));}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}}>{busy?t('正在删除…'):t('确认删除')}</ActionButton></div>
 </section></div>;
}
