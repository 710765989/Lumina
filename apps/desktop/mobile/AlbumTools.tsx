import React,{useState,useRef,useEffect,useMemo} from 'react';
import {translator,type Language} from './i18n';
import {post,type MobileApi,type MobilePermissions} from './TransferPanel';

export type Album={id:string;name:string;parentId:string|null;kind:string;mediaCount:number;childCount:number;coverId:string|null;navigationOnly?:boolean;managed?:boolean;manualCover?:boolean};
type Choice={id:string;name:string;kind:string};
type Plan={revision:string;total:number;children:string[]};
type Action='menu'|'new'|'rename'|'move'|'cover'|'delete';
type Props={language:Language;api:MobileApi;permissions:MobilePermissions;albums:Album[];parentId:string|null;album:Album|null;onClose:()=>void;onSaved:(msg:string,deleted?:string)=>void;renderPhoto:(item:Choice)=>React.ReactNode};

export function albumTargets(albums:Album[],source?:string){
 const byId=new Map(albums.map(a=>[a.id,a]));
 const path=(album:Album)=>{
  const names:string[]=[],seen=new Set<string>();
  let row:Album|undefined=album;
  while(row){
   if(row.id===source||seen.has(row.id))return null;
   names.unshift(row.name);seen.add(row.id);
   row=row.parentId?byId.get(row.parentId):undefined;
  }
  return names.join(' / ');
 };
 return albums.flatMap(row=>{
  const name=row.kind!=='smart'&&!row.navigationOnly?path(row):null;
  return name?[{id:row.id,name}]:[];
 }).sort((a,b)=>a.name.localeCompare(b.name));
}

function CoverGrid({album,api,language,selected,choose,renderPhoto}:Pick<Props,'api'|'language'|'renderPhoto'>&{album:Album;selected:string|null;choose:(id:string|null)=>void}){
 const t=translator(language),[query,setQuery]=useState(''),[items,setItems]=useState<Choice[]>([]);
 const [busy,setBusy]=useState(true),[more,setMore]=useState(false),[error,setError]=useState('');
 const offset=useRef(0),controller=useRef<AbortController>();
 async function load(reset:boolean){
  const abort=new AbortController();controller.current=abort;setBusy(true);setError('');
  try{
   const params=new URLSearchParams({albumId:album.id,offset:String(reset?0:offset.current),query:query.trim()});
   const page=await api<{items:Choice[];nextOffset:number;hasMore:boolean}>('/api/media?'+params,{signal:abort.signal});
   if(abort.signal.aborted)return;
   offset.current=page.nextOffset;setMore(page.hasMore);
   setItems(old=>reset?page.items:[...new Map([...old,...page.items].map(item=>[item.id,item])).values()]);
  }catch(e){if(!abort.signal.aborted)setError((e as Error).message);}
  finally{if(!abort.signal.aborted){setBusy(false);controller.current=undefined;}}
 }
 useEffect(()=>{
  setBusy(true);setItems([]);setMore(false);offset.current=0;
  const timer=setTimeout(()=>void load(true),query?200:0);
  return()=>{clearTimeout(timer);controller.current?.abort();};
 },[query,album.id]);
 return <>
  <button type="button" className="cover-auto" aria-pressed={selected===null} onClick={()=>choose(null)}>{t('自动选择封面')}</button>
  <input type="search" aria-label={t('搜索文件名…')} placeholder={t('搜索文件名…')} value={query} maxLength={200} onChange={e=>setQuery(e.target.value)}/>
  <div className="album-cover-list">
   {items.map(item=><button key={item.id} type="button" aria-label={item.name} aria-pressed={selected===item.id} onClick={()=>choose(item.id)}>
    {renderPhoto(item)}{item.kind==='video'&&<span>▶</span>}{selected===item.id&&<b>✓</b>}
   </button>)}
  </div>
  {busy?<p role="status">{t('正在加载…')}</p>:error?<p role="alert">{t(error)} <button type="button" onClick={()=>void load(!items.length)}>{t('重试')}</button></p>:more?<button type="button" onClick={()=>{if(!controller.current)void load(false);}}>{t('更多照片')}</button>:!items.length&&<p>{t('没有匹配的媒体')}</p>}
 </>;
}
export function AlbumTools({language,api,permissions,albums,parentId,album,onClose,onSaved,renderPhoto}:Props){
 const t=translator(language),[action,setAction]=useState<Action>(album?'menu':'new');
 const [name,setName]=useState(album?.name??''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [destination,setDestination]=useState<string|null>(album?album.parentId:permissions.manageAlbumTree?parentId:null);
 const [cover,setCover]=useState(album?.manualCover?album.coverId:null),[plan,setPlan]=useState<Plan>();
 const lock=useRef(false),[filter,setFilter]=useState('');
 const targets=useMemo(()=>albumTargets(albums,album?.id),[albums,album?.id]);
 const title={menu:album?.name??'',new:t('新建相册'),rename:t('重命名'),move:t('移动相册'),cover:t('设置封面'),delete:t('删除相册')};
 const back=()=>{if(lock.current)return;if(action==='menu'||!album)onClose();else{setAction('menu');setError('');setPlan(undefined);setFilter('');}};
 useEffect(()=>{
  const old=document.body.style.overflow;document.body.style.overflow='hidden';
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')back();};
  addEventListener('keydown',key);
  return()=>{document.body.style.overflow=old;removeEventListener('keydown',key);};
 },[action]);
 useEffect(()=>{
  if(action!=='delete'||!album)return;
  const abort=new AbortController();
  void api<Plan>('/api/edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'albums.deletePreview',id:album.id}),signal:abort.signal})
   .then(value=>{if(!abort.signal.aborted)setPlan(value);})
   .catch(e=>{if(!abort.signal.aborted)setError(e.message);});
  return()=>abort.abort();
 },[action]);
 async function submit(event:React.FormEvent){
  event.preventDefault();
  if(lock.current||action==='menu'||action==='delete'&&!plan)return;
  const command=action==='new'?{type:'albums.create',name:name.trim(),parentId:destination}:
   action==='rename'?{type:'albums.update',id:album!.id,name:name.trim()}:
   action==='move'?{type:'albums.move',id:album!.id,parentId:destination}:
   action==='cover'?{type:'albums.setCover',id:album!.id,mediaId:cover}:
   {type:'albums.delete',id:album!.id,revision:plan!.revision,confirm:true};
  lock.current=true;setBusy(true);setError('');
  try{
   await post(api,'/api/edit',command);
   onSaved(t(action==='delete'?'相册已删除，原文件已保留。':'已保存'),action==='delete'?album?.id:undefined);
  }catch(e){setError((e as Error).message);if(action==='delete')setPlan(undefined);}
  finally{lock.current=false;setBusy(false);}
 }
 const canMove=permissions.manageAlbumTree&&!album?.managed;
 const needsName=action==='new'||action==='rename';
 const invalid=needsName?!name.trim()||name.trim()===album?.name:action==='move'?destination===album?.parentId:
  action==='delete'?!plan:action==='cover'?cover===(album?.manualCover?album.coverId:null):false;
 return <div className="batch-sheet album-sheet" onClick={event=>{if(event.target===event.currentTarget&&!lock.current)onClose();}}>
  <section className="mobile-panel" role="dialog" aria-modal="true" aria-label={title[action]}>
   <div className="batch-title"><h2>{title[action]}</h2><button type="button" disabled={busy} onClick={back}>{t(action==='menu'||!album?'关闭':'返回')}</button></div>
   {action==='menu'&&album?<div className="album-commands">
    <button onClick={()=>setAction('rename')}>{t('重命名')}</button>
    {canMove&&<button onClick={()=>setAction('move')}>{t('移动相册')}</button>}
    {album.kind!=='folder'&&<button onClick={()=>setAction('cover')}>{t('设置封面')}</button>}
    {permissions.manageAlbumTree&&<button className="album-delete" onClick={()=>setAction('delete')}>{t('删除相册')}</button>}
   </div>:<form onSubmit={submit}>
    {album&&action!=='rename'&&<strong className="album-sheet-name">{album.name}</strong>}
    {needsName&&<label>{t('相册名称')}<input autoFocus required value={name} maxLength={200} disabled={busy} onFocus={e=>e.target.select()} onChange={e=>setName(e.target.value)}/></label>}
    {action==='new'&&permissions.manageAlbumTree&&<label>{t('所在位置')}<select aria-label={t('所在位置')} value={destination??''} onChange={e=>setDestination(e.target.value||null)} disabled={busy}>
     <option value="">{t('相册首页')}</option>{targets.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
    </select></label>}
    {action==='move'&&<>
     <input type="search" value={filter} maxLength={200} placeholder={t('搜索相册…')} aria-label={t('搜索相册…')} onChange={e=>setFilter(e.target.value)}/>
     <div className="album-targets">
      {[{id:'',name:t('相册首页')},...targets].filter(row=>row.name.toLowerCase().includes(filter.trim().toLowerCase())).map(row=>
       <button type="button" disabled={busy} key={row.id} onClick={()=>setDestination(row.id||null)} aria-pressed={row.id===(destination??'')}>
        <span>{row.name}</span>{row.id===(destination??'')&&<b aria-hidden="true">✓</b>}
       </button>)}
     </div>
    </>}
    {action==='cover'&&album&&<CoverGrid album={album} api={api} language={language} selected={cover} choose={setCover} renderPhoto={renderPhoto}/>}
    {action==='delete'&&(plan?<div className="album-delete-summary">
     <p>{t('只删除相册和相册内的关联，照片和视频原件会保留。')}</p>
     {plan.children.length>0&&<><strong>{t('同时删除 {0} 个子相册',[plan.children.length])}</strong><ul>{plan.children.map((child,i)=><li key={i}>{child}</li>)}</ul></>}
    </div>:!error&&<p role="status">{t('正在加载…')}</p>)}
    {error&&<p role="alert">{t(error)}</p>}
    <div className="album-form-actions">
     <button type="button" disabled={busy} onClick={onClose}>{t('取消')}</button>
     <button className={action==='delete'?'batch-danger':'primary'} disabled={busy||invalid} type="submit">{t(busy?'正在处理…':action==='delete'?'确认删除':action==='move'?'确认移动':'保存')}</button>
    </div>
   </form>}
  </section>
 </div>;
}
