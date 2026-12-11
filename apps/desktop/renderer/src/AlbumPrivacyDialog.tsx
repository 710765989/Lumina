import {announceFirstHide} from './HiddenNotice';
import {useEffect,useState} from 'react';
import {LibraryConfirmDialog} from './LibraryDialogs';
import {VaultDialog} from './SecurityTools';
import {bytesText,type Album} from './media-types';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
export function AlbumPrivacyDialog({album,encrypt,onClose,onChanged}:{album:Album;encrypt:boolean;onClose:()=>void;onChanged:()=>Promise<void>}){
 const [scope,setScope]=useState<any>(null),[error,setError]=useState('');
 useEffect(()=>{let valid=true;void window.lumina.command({type:'albums.privacyPreview',id:album.id}).then(value=>{if(valid)setScope(value);}).catch(reason=>{if(valid)setError(userErrorMessage(reason));});return()=>{valid=false;};},[album.id]);
 if(encrypt)return <VaultDialog importAlbumId={album.id} onClose={()=>{onClose();void onChanged();}}/>;
 const hidden=!album.hiddenByAlbum;
 return <LibraryConfirmDialog title={hidden?t('隐藏相册'):t('取消隐藏相册')} description={error||!scope?t(error||'正在加载…'):t('处理 {0} 个相册（包含下级），涉及 {1} 项媒体，大小 {2}。',[scope.albums.length,scope.count,bytesText(scope.bytes)])+' '+(hidden?t('相册入口及其中媒体将隐藏；其他相册中的同一媒体也会隐藏，原文件不加密。'):t('恢复所选层级及下级相册；原有的手动隐藏和标签隐藏保持生效。'))+'\n'+scope.albums.map((row:any)=>row.name).join(' / ')} confirmLabel={hidden?t('隐藏相册'):t('取消隐藏相册')} onClose={onClose} onConfirm={async()=>{if(!scope||error)throw new Error(error||t('正在加载…'));await window.lumina.command({type:'albums.setHidden',id:album.id,hidden,revision:scope.revision,confirm:true});if(hidden)announceFirstHide();void onChanged().catch(reason=>window.dispatchEvent(new CustomEvent('lumina-action-error',{detail:userErrorMessage(reason)})));}}/>;
}
