import {useEffect,useMemo,useState} from 'react';
import {albumScopeTree} from './album-scope-tree';
import {ActionButton} from './ActionControls';
import {bytesText} from './media-types';
import {t} from './i18n';
import {userErrorMessage} from './user-error';
import {libraryViewChanged} from '@lumina/contracts';
export function VaultAlbumImport({albumId,disabled,onImport}:{albumId:string;disabled:boolean;onImport:(revision:string)=>Promise<void>}){
 const [scope,setScope]=useState<any>(null),[error,setError]=useState(''),[expanded,setExpanded]=useState<Set<string>>(()=>new Set());
 const albums=useMemo(()=>albumScopeTree<{id:string;name:string;parentId:string|null}>(scope?.albums??[],albumId),[scope,albumId]);
 const branches=useMemo(()=>new Set(albums.filter((row,index)=>albums[index+1]?.depth>row.depth).map(row=>row.id)),[albums]);
 const visible=useMemo(()=>{let hiddenDepth=Infinity;return albums.filter(row=>{if(row.depth>hiddenDepth)return false;hiddenDepth=branches.has(row.id)&&!expanded.has(row.id)?row.depth:Infinity;return true;});},[albums,branches,expanded]);
 function toggle(id:string){setExpanded(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next;});}
 useEffect(()=>{setExpanded(new Set());},[albumId]);
 useEffect(()=>{let valid=true,revision=0,timer:ReturnType<typeof setTimeout>|undefined;setScope(null);setError('');const load=async()=>{const request=++revision;try{const [value,groups]=await Promise.all([window.lumina.command({type:'albums.privacyPreview',id:albumId}),window.lumina.command({type:'vault.albums'})]);if(!valid||request!==revision)return;const names=new Map<string,string>(groups.flatMap((group:any)=>group.albums.map((row:any)=>[row.id,row.name])));setScope({...value,albums:value.albums.map((row:any)=>({...row,name:names.get(row.id)??row.name}))});setError('');}catch(reason){if(valid&&request===revision){setScope(null);setError(userErrorMessage(reason));}}};void load();const stop=window.lumina.onLibraryChanged(change=>{if(!libraryViewChanged(change))return;revision++;clearTimeout(timer);timer=setTimeout(()=>void load(),200);});return()=>{valid=false;revision++;clearTimeout(timer);stop();};},[albumId]);
 return <section className="vault-album-import">
  <h4>{t('加密相册')}</h4>
  {error&&<p className="form-error" role="alert">{error}</p>}
  {scope?<>
   <p>{t('所选 {0} 个相册（包含下级），本次新增加密 {1} 项媒体，大小 {2}。',[scope.albums.length,scope.count,bytesText(scope.bytes)])}</p>
   <p className="dialog-hint">{t('相册和下级将从普通相册页移入保险库。同一媒体在其他相册中的引用也会暂时不可见；移出后恢复整理关系。')}</p>
   <p className="dialog-hint">{t('已加密的子相册会合并到所选层级，复用现有加密文件。')}</p>
   <div className="vault-tree-controls">
    <ActionButton type="button" disabled={![...branches].some(id=>!expanded.has(id))} onClick={()=>setExpanded(new Set(branches))}>{t('全部展开')}</ActionButton>
    <ActionButton type="button" disabled={![...branches].some(id=>expanded.has(id))} onClick={()=>setExpanded(new Set())}>{t('全部收拢')}</ActionButton>
    <span className="dialog-hint">{t('折叠仅影响显示，加密仍包含全部下级相册。')}</span>
   </div>
   <div className="vault-album-tree" role="list" aria-label={t('加密相册层级')}>
    {visible.map(row=>{
     const branch=branches.has(row.id),open=expanded.has(row.id);
     const content=<><span className="vault-scope-branch" aria-hidden="true">{branch?(open?'▾':'▸'):'·'}</span><span className="vault-scope-name">{row.name}</span>{row.current&&<span className="vault-current-album">{t('当前相册')}</span>}</>;
     return <div role="listitem" className={`vault-scope-row${row.current?' is-current':''}`} key={row.id} data-album-id={row.id} data-depth={row.depth} style={{paddingLeft:8+row.depth*20}} title={row.path}>
      {branch?<button type="button" className="vault-scope-toggle" aria-expanded={open} aria-label={open?t('收拢相册 {0}',[row.name]):t('展开相册 {0}',[row.name])} onClick={()=>toggle(row.id)}>{content}</button>:content}
     </div>;
    })}
   </div>
   <ActionButton className="primary" disabled={disabled} onClick={()=>onImport(scope.revision)}>{t('加密所选相册及下级')}</ActionButton>
  </>:!error&&<p role="status">{t('正在加载…')}</p>}
 </section>;
}
