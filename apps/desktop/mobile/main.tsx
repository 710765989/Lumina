import {albumsWithVisibleMedia} from '@lumina/contracts';
import {useMobileTrash} from './mobile-trash';
import {BatchEdit,batchLimit} from './BatchEdit';
import {AlbumTools,type Album} from './AlbumTools';
import {TransferPanel,type MobilePermissions} from './TransferPanel';
import {MediaActions,ShareManager} from './MediaActions';
import {SharedPage} from './SharedPage';
import {readMobileSort,sortFields,sortLabels,type MobileSortBy} from './mobile-sort';
import {MobileVideo} from './MobileVideo';
import {CertificateHelp} from './CertificateHelp';
import React,{useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {initialLanguage,translator,type Language} from './i18n';
import './style.css';
import '../shared/watermark.css';
import './dark.css';
import '../shared/hdr-badge.css';
import './editing.css';
import '../shared/control-spacing.css';
import {MorePage,type ServerInfo} from './MorePage';
import {Gallery,type View} from './Gallery';
import {LivePhoto} from './LivePhoto';
import {ZoomablePhoto} from './ZoomablePhoto';
import {Filmstrip} from './Filmstrip';
import {useViewerDisplay,ViewerDisplayButtons} from './viewer-display';
import {TransientNotice} from './TransientNotice';
import {viewerPoint} from './viewer-coordinates';
import {useViewerDismiss} from './viewer-dismiss';
import {useImage} from './use-image';
import {mobileImages} from './image-resources';
import {recordConnection} from './connection-timings';
import {mergeMediaPage,collapseMediaPairs} from './media-pages';
import {mobilePages,firstLocation,parentAlbumLocation,parentTagLocation,rootHistoryDistance,readNavigation,saveNavigation,clearNavigation,type Page,type Scope,type TabLocation} from './mobile-navigation';
type Media=import('./browser-video').BrowserSource&{id:string;sourceKey?:string;hdr?:boolean;name:string;kind:string;sizeBytes:number;modifiedAtMs:number;capturedAtMs:number|null;width:number|null;height:number|null;canDownload?:boolean;tags?:{name:string;pathIds?:string[]}[]};

type Tag={id:string;name:string;englishName?:string;parentIds:string[];rootReference?:boolean;count:number};
type Session={accountName:string;expiresAt:number;method?:'account'|'pair';deviceName?:string};
type LoginOptions={rememberAvailable:boolean;publicAccess?:boolean;pairAvailable?:boolean;saved:{username:string;autoLogin:boolean;expiresAt:number}|null};
const logoutKey='lumina.mobile.signed-out';
type MediaWindow={items:Media[];offset:number;hasMore:boolean};
class ApiError extends Error{constructor(readonly status:number,message:string){super(message);}}
async function api<T>(url:string,options:RequestInit={}):Promise<T>{
 const abort=new AbortController(),cancel=()=>abort.abort(),external=options.signal;let timedOut=false;
 if(external?.aborted)abort.abort();else external?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(()=>{timedOut=true;abort.abort();},15000),started=performance.now();
 try{const response=await fetch(url,{credentials:'same-origin',cache:'no-store',...options,signal:abort.signal}),value=await response.json();recordConnection(url,response,started);if(!response.ok)throw new ApiError(response.status,value.error);return value;}
 catch(error){if(timedOut)throw new ApiError(408,'连接超时，请检查 Wi-Fi 以及 VPN／代理的局域网直连设置。');throw error;}
 finally{clearTimeout(timer);external?.removeEventListener('abort',cancel);}
}
const loadServerInfo=(signal:AbortSignal)=>api<ServerInfo>('/api/server-info',{signal});
const mediaUrl=(item:Media|{id:string},kind='thumbnail')=>`/api/media/${encodeURIComponent(item.id)}/${kind}`;
const sizeText=(value:number)=>value<1024?`${value} B`:value<1024**2?`${(value/1024).toFixed(1)} KB`:value<1024**3?`${(value/1024**2).toFixed(1)} MB`:`${(value/1024**3).toFixed(1)} GB`;
function Icon({name}:{name:string}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==='library'?<><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="16" cy="8" r="1"/></>:name==='albums'?<><path d="M3 7h7l2-3h7a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 7V5a2 2 0 0 1 2-2h4"/></>:name==='tags'?<><path d="m3 3 8 0 10 10-8 8L3 11Z"/><circle cx="7.5" cy="7.5" r="1"/></>:name==='more'?<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>:name==='close'?<path d="m6 6 12 12M6 18 18 6"/>:name==='search'?<><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>:<path d="m14 5-7 7 7 7"/>}</svg>;}
function Photo({id,name,className=''}:{id:string;name:string;className?:string}){
 const root=useRef<HTMLSpanElement>(null),[visible,setVisible]=useState(false),[failed,setFailed]=useState(false),image=useImage(visible?mediaUrl({id}):null,0,true);
 useEffect(()=>{const node=root.current;if(!node)return;const observer=new IntersectionObserver(rows=>{if(rows.some(row=>row.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'160px'});observer.observe(node);return()=>observer.disconnect();},[id]);
 useEffect(()=>setFailed(false),[id]);
 return <span ref={root} className={`photo-frame ${className}`}>{failed||image.failed?<span className="photo-failed"><Icon name="library"/></span>:image.src?<img src={image.src} alt={name} decoding="async" onError={()=>setFailed(true)}/>:<span className="photo-pending" aria-label={name}/>}</span>;
}

function App(){
 const [language,setLanguage]=useState<Language>(initialLanguage),t=translator(language);const [session,setSession]=useState<Session|null>(null),[checking,setChecking]=useState(true),[pairBusy,setPairBusy]=useState(false),[authMode,setAuthMode]=useState<'pair'|'account'>('pair'),[code,setCode]=useState(''),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[deviceName,setDeviceName]=useState(()=>{try{return localStorage.getItem('lumina.mobile.device-name')||'我的手机';}catch{return '我的手机';}}),[error,setError]=useState('');
 const [publicAccess,setPublicAccess]=useState(false);
 const [saved,setSaved]=useState<LoginOptions['saved']>(null),[remember,setRemember]=useState(false),[autoLogin,setAutoLogin]=useState(false),[logoutBusy,setLogoutBusy]=useState(false);const logoutLock=useRef(false),viewerDirty=useRef(false);const secure=location.protocol==='https:'&&window.isSecureContext;
 const [permissions,setPermissions]=useState<MobilePermissions>({upload:false,editTags:false,editAlbums:false,deleteMedia:false,download:false,admin:false,uploadConfigured:false});
 const [mobileTheme,setMobileTheme]=useState(()=>{try{return localStorage.getItem('lumina.mobile.theme')==='dark'?'dark':'light';}catch{return 'light';}});useEffect(()=>{document.documentElement.dataset.theme=mobileTheme;document.querySelector('meta[name=theme-color]')?.setAttribute('content',mobileTheme==='dark'?'#10141b':'#f6f8fc');try{localStorage.setItem('lumina.mobile.theme',mobileTheme);}catch{}},[mobileTheme]);
 const [albumDialog,setAlbumDialog]=useState<Album|null|undefined>();

 const [page,setPage]=useState<Page>('library'),[scope,setScope]=useState<Scope|null>(null),[albumParent,setAlbumParent]=useState<string|null>(null),[showEmptyAlbums,setShowEmptyAlbums]=useState(false),[query,setQuery]=useState(''),[search,setSearch]=useState(''),[kind,setKind]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{setAlbumDialog(undefined);},[session,page]);
 const tabLocations=useRef<Partial<Record<Page,TabLocation>>>({}),scrollTarget=useRef<number>(),[moreVisited,setMoreVisited]=useState(false);
 useEffect(()=>{if(session&&page==='more')setMoreVisited(true);},[session,page]);
 const [ordering,setOrdering]=useState(readMobileSort);const {sortBy,sort}=ordering;
 useEffect(()=>{try{localStorage.setItem('lumina.mobile.sort',JSON.stringify(ordering));}catch{}},[ordering]);
 const [media,setMedia]=useState<Media[]>([]),[albums,setAlbums]=useState<Album[]>([]),[tags,setTags]=useState<Tag[]>([]),[expanded,setExpanded]=useState(new Set<string>()),[loading,setLoading]=useState(false),[hasMore,setHasMore]=useState(false),[viewer,setViewer]=useState<string|null>(null);const viewerReturnScroll=useRef<number>(),viewerHistoryPending=useRef(false),mobileHistoryDepth=useRef(0);
 const [view,setView]=useState<View>(()=>{try{const value=localStorage.getItem('lumina.mobile.view');return ['grid','timeline','masonry','list'].includes(value??'')?value as View:'grid';}catch{return 'grid';}}),[liveEnabled,setLiveEnabled]=useState(()=>{try{return localStorage.getItem('lumina.mobile.live')!=='false';}catch{return true;}});
 useEffect(()=>{try{localStorage.setItem('lumina.mobile.view',view);}catch{}},[view]);
 useEffect(()=>{try{localStorage.setItem('lumina.mobile.live',String(liveEnabled));}catch{}},[liveEnabled]);
 const catalogCache=useRef(new Map<string,{refresh:number;items:any[]}>());
 const mediaCache=useRef(new Map<string,MediaWindow>());const remoteRevision=useRef<number>();
 const [catalogLoading,setCatalogLoading]=useState(false);const bottom=useRef<HTMLDivElement>(null),loadingRef=useRef(false),generation=useRef(0),pairLock=useRef(false),catalogRequest=useRef(0),mediaRequest=useRef<AbortController>(),mediaOffset=useRef(0);
 const fail=useCallback((reason:unknown)=>{if((reason as Error)?.name==='AbortError')return;if(reason instanceof ApiError&&reason.status===401){clearNavigation();scrollTarget.current=undefined;tabLocations.current={};mediaCache.current.clear();catalogCache.current.clear();setPage('library');setSession(null);setViewer(null);setMedia([]);setAlbums([]);setTags([]);setError(publicAccess?'连接已失效，请重新登录。':'连接已失效，请重新登录或使用配对码连接。');}else setError(reason instanceof ApiError?reason.message:reason instanceof TypeError?(publicAccess?'请检查公网地址和代理连接。':'无法连接电脑，请检查网络和局域网服务。'):'暂时无法加载，请稍后重试。');},[publicAccess]);
 useEffect(()=>{mobileImages.clear();},[session?.expiresAt]);
 useEffect(()=>{const expired=()=>fail(new ApiError(401,'连接已失效，请重新登录或使用配对码连接。'));addEventListener('lumina-mobile-session-expired',expired);return()=>removeEventListener('lumina-mobile-session-expired',expired);},[fail]);
 useEffect(()=>{document.documentElement.lang=language;try{localStorage.setItem('lumina.mobile.language',language);}catch{}},[language]);
 useEffect(()=>{const abort=new AbortController();void (async()=>{
  try{const [current,options]=await Promise.all([api<Session>('/api/session',{signal:abort.signal}).catch(reason=>{if(reason instanceof ApiError&&reason.status===401)return null;throw reason;}),api<LoginOptions>('/api/login-options',{signal:abort.signal})]);if(abort.signal.aborted)return;setPublicAccess(Boolean(options.publicAccess));if(options.pairAvailable===false)setAuthMode('account');setSaved(options.saved);if(options.saved){setUsername(options.saved.username);setAuthMode('account');setRemember(true);setAutoLogin(options.saved.autoLogin);}
   let loggedOut=false;try{loggedOut=localStorage.getItem(logoutKey)==='true';}catch{}
   const navigation=current?readNavigation(current):null;
   if(current&&(navigation||current.method!=='account'||options.saved?.autoLogin)&&!loggedOut){connectSession(current,navigation);return;}
   clearNavigation();
   if(current)await api('/api/logout',{method:'POST',signal:abort.signal});
   if(!current&&secure&&options.saved?.autoLogin&&!loggedOut){try{const result=await api<Session>('/api/login-saved',{method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({automatic:true})});if(!abort.signal.aborted)connectSession(result,null);}catch(reason){if(!abort.signal.aborted){setAutoLogin(false);setError('自动登录未完成，请手动登录。');}}}
  }catch(reason){if(!abort.signal.aborted)fail(reason);}finally{if(!abort.signal.aborted)setChecking(false);}
 })();return()=>abort.abort();},[]);
 // Preserve selection and pending moves during polling. Permissions are always rechecked.
 const deferCatalogRefresh=useRef(false);
 useEffect(()=>{if(!session)return;const controller=new AbortController();let busy=false;const update=async()=>{if(busy||document.hidden)return;busy=true;try{const [value,cap]=await Promise.all([api<{revision:number}>('/api/revision',{signal:controller.signal}),api<MobilePermissions>('/api/permissions',{signal:controller.signal})]);if(controller.signal.aborted)return;setPermissions(cap);if(remoteRevision.current!==undefined&&value.revision!==remoteRevision.current){if(deferCatalogRefresh.current)return;refreshCurrentView();}remoteRevision.current=value.revision;}catch(e){if(!controller.signal.aborted)fail(e);}finally{busy=false;}};void update();const timer=setInterval(()=>{if(!viewer)void update();},5000);const show=()=>{if(!document.hidden)void update();};document.addEventListener('visibilitychange',show);return()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',show);};},[session?.expiresAt,Boolean(viewer)]);
 useEffect(()=>{const timer=setTimeout(()=>setSearch(query.trim()),220);return()=>clearTimeout(timer);},[query]);
 const accountName=session?.accountName==='本机图库'?t('本机图库'):session?.accountName;
 const showMedia=page==='library'||Boolean(scope),listKey=JSON.stringify([scope,search,kind,sortBy,sort,refresh,session?.expiresAt]);
 const load=useCallback(async(reset=false)=>{
  if(!session||!showMedia||loadingRef.current)return;loadingRef.current=true;setLoading(true);setError('');const version=generation.current,abort=new AbortController();mediaRequest.current=abort;
  try{const offset=reset?0:mediaOffset.current,params=new URLSearchParams({query:search,offset:String(offset),sortBy,sort});if(kind==='live')params.set('liveOnly','true');else if(kind)params.set('kind',kind);if(scope?.type==='album')params.set('albumId',scope.id);if(scope?.type==='tag'){if(scope.pathIds)params.set('tagPath',JSON.stringify(scope.pathIds));else params.set('tagId',scope.id);}const result=await api<{items:Media[];hasMore:boolean;nextOffset?:number}>(`/api/media?${params}`,{signal:abort.signal});if(generation.current!==version)return;const next={items:mergeMediaPage(mediaCache.current.get(listKey)?.items??[],result.items,reset),offset:result.nextOffset??offset+result.items.length,hasMore:result.hasMore};
   rememberMedia(listKey,next);mediaOffset.current=next.offset;setMedia(next.items);setHasMore(next.hasMore);
  }catch(reason){if(generation.current===version)fail(reason);}finally{if(generation.current===version){loadingRef.current=false;setLoading(false);}}
 },[session,showMedia,search,kind,sortBy,sort,scope,listKey,fail]);
 const [livePairs,setLivePairs]=useState<{key:string;items:Map<string,string>}>({key:'',items:new Map()});

 function pairMedia(photoId:string,videoId:string){if(!media.some(item=>item.id===photoId&&item.kind==='photo'))return;setLivePairs(previous=>{if(previous.key===listKey&&previous.items.get(photoId)===videoId)return previous;const items=new Map(previous.key===listKey?previous.items:[]);items.set(photoId,videoId);return {key:listKey,items};});setViewer(current=>current===videoId?photoId:current);}
 const [selected,setSelected]=useState<Set<string>|null>(null),[batch,setBatch]=useState<{action:'edit'|'trash';ids:string[]}|null>(null);
 const [notice,setNotice]=useState('');
 const canEdit=permissions.editTags||permissions.editAlbums;
 const canSelect=canEdit||permissions.deleteMedia;
 const selecting=Boolean(selected&&showMedia&&canSelect);
 const clearBatch=()=>{setSelected(null);setBatch(null);};
 const trash=useMobileTrash(api,session,(ids,result)=>{
  if(result.status==='expired'){fail(new ApiError(401,''));return;}
  const removed=new Set(result.status==='completed'?ids:result.completed??[]);
  const localCount=media.reduce((n,row)=>n+Number(removed.has(row.id)),0);
  if(removed.size){
   // A page requested before the PC finished can contain the old rows and
   // the old offset. Discard it before unlocking the optimistic filter.
   if(loadingRef.current){
    generation.current++;mediaRequest.current?.abort();loadingRef.current=false;setLoading(false);
    if(!media.length)void latestLoad.current(true);
   }
   mediaOffset.current=Math.max(0,mediaOffset.current-localCount);
   const remaining=media.filter(row=>!removed.has(row.id));
   mediaCache.current.clear();catalogCache.current.clear();
   if(showMedia)rememberMedia(listKey,{items:remaining,offset:mediaOffset.current,hasMore});
   setMedia(remaining);
  }
  if(result.status==='completed'){
   setNotice(t('已移入电脑回收站'));
  }else{
   setNotice(t(result.status==='paused'?'任务已暂停，未处理的项目仍保留。':result.status==='cancelled'?'任务已取消，未处理的项目仍保留。':
    result.status==='busy'?'电脑任务队列已满，请稍后再试。':
    result.status==='failed'?'重试后仍有文件未能移入回收站，请在电脑上查看。':'未能确认移入结果，请检查连接和电脑任务列表。'));
  }
  // Unlocking pending rows restores failures in place, including when
  // offline. Avoid resetting the current viewer and the scroll position.
  if(!showMedia&&removed.size)refreshCurrentView();
 });
 deferCatalogRefresh.current=selecting||trash.pending.size>0;
 const visibleMedia=useMemo(()=>collapseMediaPairs(media,livePairs.key===listKey?livePairs.items:new Map()).filter(row=>!trash.pending.has(row.id)),[media,livePairs,listKey,trash.pending]);
 const picked=useMemo(()=>visibleMedia.filter(row=>selected?.has(row.id)).map(row=>row.id),[selected,visibleMedia]);
 function moveToTrash(ids:string[]){
  const pairs=livePairs.key===listKey?livePairs.items:new Map<string,string>();
  if(!trash.start(ids,pairs))return;
  clearBatch();setNotice(t('正在移入电脑回收站…'));
  if(viewer&&ids.includes(viewer)){
   const index=visibleMedia.findIndex(item=>item.id===viewer);
   const next=visibleMedia[index+1]??visibleMedia[index-1];
   if(next)setViewer(next.id);else closeViewer();
  }
 }
 useEffect(()=>{clearBatch();setNotice('');},[page,scope,kind,search,sortBy,sort,session?.expiresAt,canSelect]);
 useEffect(()=>{if(!session)setPermissions({upload:false,editTags:false,editAlbums:false,deleteMedia:false,download:false,admin:false,uploadConfigured:false});},[session]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(timer);},[notice]);
 function selectMedia(id:string){
  if(!selecting){openViewer(id);return;}
  if(picked.length>=batchLimit&&!selected?.has(id)){setNotice(t('每次最多选择 {0} 项',[batchLimit]));return;}
  const next=new Set(picked);if(!next.delete(id))next.add(id);setSelected(next);
 }
 function rememberMedia(key:string,value:MediaWindow){
  const cache=mediaCache.current;
  cache.delete(key);cache.set(key,value);
  while(cache.size>6)cache.delete(cache.keys().next().value!);
 }
 const latestLoad=useRef(load);latestLoad.current=load;
 useLayoutEffect(()=>{
  generation.current++;mediaRequest.current?.abort();loadingRef.current=false;
  const cached=session&&showMedia?mediaCache.current.get(listKey):undefined;
  mediaOffset.current=cached?.offset??0;setMedia(cached?.items??[]);setHasMore(cached?.hasMore??false);setLoading(false);
  if(cached)rememberMedia(listKey,cached);
  else if(session&&showMedia)void latestLoad.current(true);
  return()=>{generation.current++;mediaRequest.current?.abort();loadingRef.current=false;};
 },[listKey,showMedia]);
 useEffect(()=>{const node=bottom.current;if(!node||!session||!hasMore)return;const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)&&!loadingRef.current)void latestLoad.current();},{rootMargin:'400px'});observer.observe(node);return()=>observer.disconnect();},[session,hasMore,media.length,visibleMedia.length,showMedia]);
 useEffect(()=>{catalogCache.current.clear();setAlbums([]);setTags([]);},[session?.expiresAt]);
 useEffect(()=>{
  const version=++catalogRequest.current;if(!session||page!=='albums'&&page!=='tags'){setCatalogLoading(false);return;}
  const cached=catalogCache.current.get(page);
  if(cached?.refresh===refresh){if(page==='albums')setAlbums(cached.items);else setTags(cached.items);setCatalogLoading(false);return;}
  const abort=new AbortController();setCatalogLoading(true);setError('');
  api<{items:any[]}>(page==='albums'?'/api/albums':'/api/tags?counts=0',{signal:abort.signal}).then(value=>{if(version===catalogRequest.current){catalogCache.current.set(page,{refresh,items:value.items});if(page==='albums')setAlbums(value.items);else setTags(value.items);}}).catch(reason=>{if(version===catalogRequest.current)fail(reason);}).finally(()=>{if(version===catalogRequest.current)setCatalogLoading(false);});
  return()=>abort.abort();
 },[session,refresh,page]);
 useEffect(()=>{
  if(!session||page!=='tags'||!tags.some(tag=>tag.count===undefined))return;let valid=true;const abort=new AbortController();
  void api<{items:Tag[]}>('/api/tags?counts=1',{signal:abort.signal}).then(value=>{if(valid){setTags(value.items);catalogCache.current.set('tags',{refresh,items:value.items});}}).catch(reason=>{if(valid&&reason instanceof ApiError&&reason.status===401)fail(reason);});
  return()=>{valid=false;abort.abort();};
 },[session,page,tags,refresh,fail]);
 useEffect(()=>{
  if(!session)return;
  const initial=history.state as {luminaMobileRoute?:boolean;page?:Page;location?:TabLocation;mobileHistoryDepth?:number}|null;
  if(!initial?.luminaMobileRoute)history.replaceState(routeState(page,firstLocation()),'',location.href);
  else if(typeof initial.mobileHistoryDepth==='number')mobileHistoryDepth.current=Math.max(0,initial.mobileHistoryDepth);
  const back=(event:PopStateEvent)=>{
   const state=event.state as {luminaMobileRoute?:boolean;page?:Page;location?:TabLocation;mobileHistoryDepth?:number}|null;
   mobileHistoryDepth.current=typeof state?.mobileHistoryDepth==='number'?Math.max(0,state.mobileHistoryDepth):Math.max(0,mobileHistoryDepth.current-1);
   if(viewer||viewerHistoryPending.current){viewerHistoryPending.current=false;setViewer(null);return;}
   const current=tabLocations.current[page]??firstLocation();
   const previousAlbumLocation=state?.luminaMobileRoute&&state.page==='albums'?state.location:undefined;
   const parentLocation=page==='albums'?parentAlbumLocation(current,albums,previousAlbumLocation):null;
   if(parentLocation){
    history.replaceState(routeState(page,parentLocation),'',window.location.href);
    applyLocation(page,parentLocation);return;
   }
   if(page==='tags'&&current.scope?.type==='tag'){
    const parent=parentTagLocation(state?.luminaMobileRoute?state.page:undefined,state?.luminaMobileRoute?state.location:undefined);
    history.replaceState(routeState(page,parent),'',location.href);
    applyLocation(page,parent);return;
   }
   if(current.scope||current.albumParent||current.query||current.kind){
    const home=firstLocation();applyLocation(page,home);
    history.replaceState(routeState(page,home),'',location.href);return;
   }
   mobileHistoryDepth.current=0;
   history.go(-rootHistoryDistance((state?.mobileHistoryDepth??0)));
  };
  addEventListener('popstate',back);
  return()=>{removeEventListener('popstate',back);};
 },[session?.expiresAt,Boolean(viewer),page,scope,albumParent,albums]);
 useEffect(()=>{const focus=()=>{if(session){void api('/api/session').catch(fail);}};addEventListener('focus',focus);return()=>removeEventListener('focus',focus);},[session,fail]);
 useEffect(()=>{if(!session)return;const timer=setInterval(()=>void api('/api/session').catch(fail),60000);return()=>clearInterval(timer);},[session,fail]);
 async function pair(event:React.FormEvent){event.preventDefault();if(pairLock.current||logoutLock.current)return;pairLock.current=true;setPairBusy(true);setError('');try{
  const useSaved=authMode==='account'&&!password&&saved?.username===username;
  const result=await api<Session>(authMode==='pair'?'/api/pair':useSaved?'/api/login-saved':'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(authMode==='pair'?{code,name:deviceName.trim()||t('我的手机')}:useSaved?{autoLogin:secure&&autoLogin,name:deviceName.trim()||t('我的手机')}:{username,password,rememberPassword:secure&&remember,autoLogin:secure&&autoLogin,name:deviceName.trim()||t('我的手机')})});
  if(authMode==='account'){if(!remember){await api('/api/forget-login',{method:'POST'});setSaved(null);}else setSaved({username,autoLogin,expiresAt:Date.now()+30*86400000});}try{localStorage.removeItem(logoutKey);}catch{}
  setCode('');setPassword('');connectSession(result,null);
 }catch(reason){if(reason instanceof ApiError){setError(reason.message);if(reason.status===401&&authMode==='account'&&!password){setSaved(null);setAutoLogin(false);}}else fail(reason);}finally{pairLock.current=false;setPairBusy(false);}}
 async function disconnect(){if(logoutLock.current)return;logoutLock.current=true;setLogoutBusy(true);try{localStorage.setItem(logoutKey,'true');}catch{}clearNavigation();tabLocations.current={};scrollTarget.current=undefined;mobileHistoryDepth.current=0;viewerHistoryPending.current=false;mediaCache.current.clear();setAutoLogin(false);setSaved(value=>value?{...value,autoLogin:false}:null);setSession(null);setViewer(null);setMedia([]);setAlbums([]);setTags([]);setScope(null);setPage('library');setPassword('');setError('');try{await api('/api/logout',{method:'POST'});}catch{}finally{logoutLock.current=false;setLogoutBusy(false);}}
 async function forget(){if(pairLock.current||logoutLock.current)return;pairLock.current=true;setPairBusy(true);setError('');try{await api('/api/forget-login',{method:'POST'});setSaved(null);setUsername('');setPassword('');setRemember(false);setAutoLogin(false);}catch(reason){fail(reason);}finally{pairLock.current=false;setPairBusy(false);}}
 function routeState(next:Page,location:TabLocation){return {luminaMobileRoute:true,page:next,location,mobileHistoryDepth:mobileHistoryDepth.current};}
 function applyLocation(next:Page,location:TabLocation){
  scrollTarget.current=location.top||undefined;
  setPage(next);setScope(location.scope);setAlbumParent(location.albumParent);
  setQuery(location.query);setSearch(location.query.trim());setKind(location.kind);setError('');
  window.scrollTo(0,0);
  if(session)tabLocations.current[next]=location;
 }
 function pushLocation(next:Page,location:TabLocation){
  rememberLocation();
  mobileHistoryDepth.current++;
  history.pushState(routeState(next,location),'',window.location.href);
  applyLocation(next,location);
 }
 function connectSession(current:Session,navigation:ReturnType<typeof readNavigation>){
  mobileHistoryDepth.current=0;viewerHistoryPending.current=false;if(current.deviceName){setDeviceName(current.deviceName);try{localStorage.setItem('lumina.mobile.device-name',current.deviceName);}catch{}}mediaCache.current.clear();catalogCache.current.clear();remoteRevision.current=undefined;setMoreVisited(false);
  tabLocations.current=navigation?.tabs??{};
  const next=navigation?.page??'library';
  setExpanded(new Set(navigation?.expanded??[]));setShowEmptyAlbums(navigation?.showEmptyAlbums??false);
  applyLocation(next,tabLocations.current[next]??firstLocation());
  setSession(current);
 }
 function rememberLocation(){
  if(!session)return;
  const current={scope,albumParent,query,kind,top:scrollTarget.current??window.scrollY};
  tabLocations.current[page]=current;
  const state=history.state as {luminaMobileRoute?:boolean;page?:Page;location?:TabLocation}|null;
  if(state?.luminaMobileRoute&&state.page===page)history.replaceState({...state,location:current},'',window.location.href);
  saveNavigation(session,page,tabLocations.current,expanded,showEmptyAlbums);
 }
 const rememberCurrent=useRef(rememberLocation);rememberCurrent.current=rememberLocation;
 useEffect(()=>{
  const before=history.scrollRestoration;history.scrollRestoration='manual';
  let timer:ReturnType<typeof setTimeout>|undefined;
  const persist=()=>rememberCurrent.current();
  const scrolled=()=>{clearTimeout(timer);timer=setTimeout(persist,120);};
  const interrupt=()=>{scrollTarget.current=undefined;};
  addEventListener('scroll',scrolled,{passive:true});addEventListener('pagehide',persist);
  addEventListener('wheel',interrupt,{passive:true});addEventListener('touchmove',interrupt,{passive:true});
  return()=>{history.scrollRestoration=before;clearTimeout(timer);removeEventListener('scroll',scrolled);removeEventListener('pagehide',persist);removeEventListener('wheel',interrupt);removeEventListener('touchmove',interrupt);};
 },[]);
 useEffect(()=>{rememberCurrent.current();},[session,page,scope,albumParent,query,kind,expanded,showEmptyAlbums]);
 useLayoutEffect(()=>{
  const target=scrollTarget.current;
  if(!session||target===undefined)return;
  if(showMedia&&!error&&mediaCache.current.get(listKey)?.items!==media)return;
  if(!showMedia&&(page==='albums'||page==='tags')&&catalogCache.current.get(page)?.refresh!==refresh&&!error)return;
  const available=Math.max(0,document.documentElement.scrollHeight-innerHeight);
  if(available>=target){window.scrollTo(0,target);scrollTarget.current=undefined;return;}
  if(showMedia){
   if(loadingRef.current)return;
   if(hasMore){void latestLoad.current();return;}
  }else if(page==='more'&&!error){
   // The information panel loads independently of the album and media lists.
   const main=document.querySelector('.mobile-main');
   if(main){const observer=new ResizeObserver(()=>{if(document.documentElement.scrollHeight-innerHeight>=target){observer.disconnect();window.scrollTo(0,target);scrollTarget.current=undefined;}});observer.observe(main);return()=>observer.disconnect();}
  }
  window.scrollTo(0,available);scrollTarget.current=undefined;
 },[session,page,scope,albumParent,media,albums,tags,loading,catalogLoading,hasMore,refresh,error]);
 useLayoutEffect(()=>{
  if(viewer||viewerReturnScroll.current===undefined)return;
  const top=viewerReturnScroll.current;
  viewerReturnScroll.current=undefined;
  window.scrollTo(0,top);
 },[viewer]);
 function navigate(next:Page){
  const target=next!==page?tabLocations.current[next]:undefined;
  if(next===page){const home=firstLocation();pushLocation(page,home);if(page==='tags')setExpanded(new Set());return;}
  rememberLocation();
  const nextLocation=target??firstLocation();
  history.replaceState(routeState(next,nextLocation),'',window.location.href);
  applyLocation(next,nextLocation);
 }
 function openScope(next:Scope){
  pushLocation(next.type==='album'?'albums':'tags',{...firstLocation(),scope:next});
 }
 function openAlbumFolder(id:string){
  pushLocation('albums',{...firstLocation(),albumParent:id});
 }
 function goToAlbumFolder(id:string|null){
  pushLocation('albums',{...firstLocation(),albumParent:id});
 }
 function refreshCurrentView(){
  if(scrollTarget.current===undefined&&window.scrollY>0)scrollTarget.current=window.scrollY;
  mediaCache.current.clear();
  mobileImages.invalidateThumbnails();
  setRefresh(value=>value+1);
 }
 function openViewer(id:string){rememberLocation();viewerReturnScroll.current=window.scrollY;viewerHistoryPending.current=true;mobileHistoryDepth.current++;history.pushState({luminaViewer:true,mobileHistoryDepth:mobileHistoryDepth.current},'',location.href);setViewer(id);}
 function closeViewer(){setViewer(null);if(viewerDirty.current){viewerDirty.current=false;refreshCurrentView();}if(history.state?.luminaViewer)history.back();}
 const locale=language==='zh-CN'?'zh-CN':language==='ja'?'ja-JP':'en';
 const parent=albums.find(album=>album.id===(scope?.type==='album'?scope.id:albumParent));const crumbs:Album[]=[];let current=parent;const seen=new Set<string>();while(current&&!seen.has(current.id)){seen.add(current.id);crumbs.unshift(current);current=albums.find(album=>album.id===current!.parentId);}
 const withMedia=useMemo(()=>albumsWithVisibleMedia(albums),[albums]);
 const browseAlbums=useMemo(()=>showEmptyAlbums&&permissions.editAlbums?albums:albums.filter(album=>withMedia.has(album.id)),[albums,withMedia,showEmptyAlbums,permissions.editAlbums]);
 const browseIds=useMemo(()=>new Set(browseAlbums.map(album=>album.id)),[browseAlbums]);
 const childCounts=useMemo(()=>{
  const counts=new Map<string,number>();
  for(const album of browseAlbums)if(album.parentId)counts.set(album.parentId,(counts.get(album.parentId)??0)+1);
  return counts;
 },[browseAlbums]);
 useEffect(()=>{
  const currentId=scope?.type==='album'?scope.id:albumParent;
  if(catalogLoading||catalogCache.current.get('albums')?.refresh!==refresh||page!=='albums'||!currentId||browseIds.has(currentId))return;
  const nearest=crumbs.slice(0,-1).reverse().find(row=>browseIds.has(row.id));
  setScope(null);setAlbumParent(nearest?.id??null);setQuery('');setSearch('');
 },[browseIds,page,scope,albumParent,catalogLoading,refresh]);
 useEffect(()=>{
  if(page==='tags'&&scope?.type==='tag'&&catalogCache.current.get('tags')?.refresh===refresh&&!tags.some(tag=>tag.id===scope.id)){
   applyLocation('tags',firstLocation());
  }
 },[page,scope,tags,refresh]);
 const albumRows=browseAlbums.filter(album=>search?album.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()):album.parentId===albumParent);
 const tagTree=useMemo(()=>{const children=new Map<string,Tag[]>(),roots:Tag[]=[];for(const tag of tags){if(!tag.parentIds?.length||tag.rootReference)roots.push(tag);for(const id of tag.parentIds??[])children.set(id,[...(children.get(id)??[]),tag]);}return {children,roots};},[tags]);
 function tagRows(parentId:string|null,pathIds:string[]=[],depth=0):React.ReactNode{if(depth>4)return null;return (search?tags.filter(tag=>[tag.name,tag.englishName??''].some(value=>value.toLocaleLowerCase().includes(search.toLocaleLowerCase()))):parentId?tagTree.children.get(parentId)??[]:tagTree.roots).filter(tag=>!pathIds.includes(tag.id)).map(tag=>{const next=search?[tag.id]:[...pathIds,tag.id],key=next.join('/'),children=tagTree.children.has(tag.id);return <React.Fragment key={key}><div className={`tag-row tag-depth-${Math.min(depth,4)}`}><button className="tag-open" onClick={()=>openScope({type:'tag',id:tag.id,name:tag.name,...!search?{pathIds:next}:{}})}><span className="tag-symbol">#</span><span>{tag.name}<small>{tag.count===undefined?'…':tag.count} {t('项')}</small></span></button>{children&&!search&&<button className="tag-expand" aria-label={`${t(expanded.has(key)?'收起':'展开')} ${tag.name}`} onClick={()=>setExpanded(rows=>{const next=new Set(rows);if(next.has(key))next.delete(key);else next.add(key);return next;})}>{expanded.has(key)?'−':'+'}</button>}</div>{!search&&expanded.has(key)&&tagRows(tag.id,next,depth+1)}</React.Fragment>;});}
 const languagePicker=<select className="language" aria-label="Language" value={language} onChange={event=>setLanguage(event.target.value as Language)}><option value="zh-CN">中文</option><option value="en">EN</option><option value="ja">日本語</option></select>;
 if(checking)return <main className="connect"><div className="brand-icon"><Icon name="library"/></div><h1>Lumina</h1><p role="status">{t('正在连接…')}</p></main>;
 if(!session&&page==='more')return <><header className="mobile-header"><button className="help-back" onClick={()=>navigate('library')}><Icon name="back"/>{t('返回登录')}</button>{languagePicker}</header><main className="mobile-main"><div className="page-heading"><h1>{t('更多')}</h1></div><MorePage publicAccess={publicAccess} language={language} session={null} loadInfo={loadServerInfo} onError={fail} api={api}/></main></>;
 if(!session)return <main className="connect"><div className="connect-top"><span className="connect-brand"><img src="/icons/app-192.png" alt=""/>{publicAccess?'LUMINA · HTTPS':'LUMINA · LOCAL'}</span>{languagePicker}</div><p className="connect-subtitle">{t(publicAccess?'请使用电脑上已启用的账号登录。':'请使用配对码，或使用已启用的本地账号登录。')}</p>{!publicAccess&&location.protocol==='https:'&&!window.isSecureContext&&<CertificateHelp language={language}/>}{!publicAccess&&<div className="auth-tabs"><button type="button" className={authMode==='pair'?'active':''} onClick={()=>{setAuthMode('pair');setError('');}}>{t('配对码')}</button><button type="button" className={authMode==='account'?'active':''} onClick={()=>{setAuthMode('account');setError('');}}>{t('账号登录')}</button></div>}<form onSubmit={pair}>{authMode==='pair'?<label>{t('配对码')}<input className="pair-code" aria-label={t('配对码')} inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" maxLength={6} value={code} onChange={event=>setCode(event.target.value.replace(/\D/gu,''))} placeholder="000000" required/></label>:<><label>{t('登录账号')}<input aria-label={t('登录账号')} autoComplete="username" maxLength={64} value={username} onChange={event=>{setUsername(event.target.value);setPassword('');}} required/></label><label>{t('密码')}<input aria-label={t('密码')} type="password" autoComplete="current-password" maxLength={128} value={password} onChange={event=>setPassword(event.target.value)} placeholder={saved?.username===username?t('已记住密码'):undefined} required={!saved||saved.username!==username}/></label><div className="mobile-login-options"><label><input type="checkbox" checked={remember} disabled={!secure||pairBusy} onChange={event=>{setRemember(event.target.checked);if(!event.target.checked)setAutoLogin(false);}}/>{t('记住密码')}</label><label><input type="checkbox" checked={autoLogin} disabled={!secure||pairBusy} onChange={event=>{setAutoLogin(event.target.checked);if(event.target.checked)setRemember(true);}}/>{t('自动登录')}</label></div>{!secure&&<p className="login-options-note">{t('记住密码和自动登录需要可信 HTTPS 连接。')}</p>}{saved&&<button type="button" className="forget-login" disabled={pairBusy} onClick={()=>void forget()}>{t('忘记此账号')}</button>}</>}{error&&<p className="error" role="alert">{t(error)}</p>}<button className="primary" disabled={logoutBusy||pairBusy||authMode==='pair'&&code.length!==6||authMode==='account'&&(!username.trim()||!password&&saved?.username!==username)}>{t(pairBusy?'正在连接…':authMode==='account'?'登录并查看':'连接图库')}</button></form><p className="connect-note">{t(publicAccess?'连接时请保持电脑和 HTTPS 代理运行。':'请先连接同一个 Wi-Fi，电脑上的 Lumina 需要保持运行。')}</p><button className="login-help" onClick={()=>navigate('more')}>{t('连接帮助与关于')}</button></main>;
 return <><header className="mobile-header"><a className="brand" href="#" onClick={event=>{event.preventDefault();navigate('library');}}><span className="mini-logo"><img src="/icons/app-192.png" alt=""/></span>Lumina</a><div className="header-actions">{languagePicker}<button aria-label={t('刷新')} title={t('刷新')} onClick={refreshCurrentView}>↻</button><button className="disconnect" disabled={logoutBusy} onClick={()=>void disconnect()}>{t(logoutBusy?'正在退出…':'退出登录')}</button></div></header><main className="mobile-main"><div className="page-heading"><div><p className="eyebrow">{accountName} · {t(Object.entries(permissions).some(([key,v])=>['upload','editTags','editAlbums','deleteMedia','download'].includes(key)&&v)?'按账号权限访问':'仅查看')}</p><h1>{scope?.name??t(page==='library'?'图库':page==='albums'?'相册':page==='more'?'更多':'标签')}</h1></div>{page==='albums'&&!scope&&permissions.editAlbums&&permissions.createAlbums&&(!albumParent||permissions.manageAlbumTree&&!parent?.navigationOnly)&&
 <button className="album-create" aria-label={t('新建相册')} onClick={()=>setAlbumDialog(null)}>＋</button>}
 {showMedia&&<span className="loaded-count">{visibleMedia.length}{hasMore?'+':''} {t('项')}</span>}</div>{(scope||albumParent)&&<div className="breadcrumbs"><button onClick={()=>applyLocation(page,firstLocation())}><Icon name="back"/>{t('返回')}</button>{page==='albums'&&crumbs.map((album,index)=><button key={album.id} onClick={()=>goToAlbumFolder(index===crumbs.length-1?album.parentId??null:album.id)}>{album.name}</button>)}{scope?.type==='tag'&&<span>{scope.pathIds?.map(id=>tags.find(tag=>tag.id===id)?.name??'').join(' > ')}</span>}</div>}{(page==='more'||moreVisited)&&<div hidden={page!=='more'}><MorePage publicAccess={publicAccess} language={language} session={session} loadInfo={loadServerInfo} onError={fail} api={api} refresh={refresh} onLogout={()=>void disconnect()} logoutBusy={logoutBusy}/><section className="more-card"><label>{t('主题')}<select aria-label={t('主题')} value={mobileTheme} onChange={e=>setMobileTheme(e.target.value)}><option value="light">{t('浅色')}</option><option value="dark">{t('黑色')}</option></select></label></section>{(permissions.upload||permissions.admin)&&<TransferPanel language={language} api={api} permissions={permissions} onChanged={refreshCurrentView}/>}{permissions.sharing!==false&&<ShareManager api={api} language={language}/>}</div>}
 {page!=='more'&&<><div className="search-field"><Icon name="search"/><input type="search" aria-label={t(showMedia?'搜索文件名…':page==='albums'?'搜索相册…':'搜索标签…')} placeholder={t(showMedia?'搜索文件名…':page==='albums'?'搜索相册…':'搜索标签…')} value={query} maxLength={200} onChange={event=>setQuery(event.target.value)}/></div>{showMedia&&<div className="view-controls"><label>{t('视图')}<select aria-label={t('视图切换')} value={view} onChange={event=>setView(event.target.value as View)}>{(['grid','timeline','masonry','list'] as View[]).map(value=><option value={value} key={value}>{t(value==='grid'?'网格视图':value==='timeline'?'时间视图':value==='masonry'?'瀑布视图':'列表视图')}</option>)}</select></label>
 {canSelect&&<button className="batch-toggle" aria-pressed={selecting} disabled={!visibleMedia.length&&!selecting} onClick={()=>selecting?clearBatch():setSelected(new Set())}>{t(selecting?'取消多选':'多选')}</button>}
 </div>}{showMedia&&<div className="filters"><div>{[['','全部'],['photo','照片'],['video','视频'],['live','实况']].map(([value,label])=><button key={value} className={kind===value?'selected':''} onClick={()=>setKind(value!)}>{t(label!)}</button>)}</div><div className="mobile-sort-controls"><select aria-label={t('排序依据')} value={sortBy} onChange={event=>setOrdering(value=>({...value,sortBy:event.target.value as MobileSortBy}))}>{sortFields.map(field=><option key={field} value={field}>{t(sortLabels[field])}</option>)}</select><select aria-label={t('排序方向')} value={sort} onChange={event=>setOrdering(value=>({...value,sort:event.target.value as 'asc'|'desc'}))}><option value="desc">{t('倒序')}</option><option value="asc">{t('正序')}</option></select></div></div>}{error&&<div className="error" role="alert">{t(error)} <button onClick={refreshCurrentView}>{t('重试')}</button></div>}
 {showMedia?<><Gallery sortBy={sortBy} key={String(session.expiresAt)+':'+refresh} items={visibleMedia} onPair={pairMedia} view={view} language={language} liveEnabled={liveEnabled&&!viewer} onToggleLive={()=>setLiveEnabled(value=>!value)} selected={selecting?selected:null} onOpen={selectMedia} renderPhoto={item=><Photo id={item.id} name={item.name}/>}/>{loading&&<p className="loading" role="status"><span className="spinner"/>{t('正在加载…')}</p>}{!loading&&!visibleMedia.length&&!error&&<div className="empty"><Icon name="library"/><h2>{t('没有匹配的媒体')}</h2><p>{t('换个搜索词，或清除筛选再试试。')}</p></div>}<div ref={bottom} className="load-more">{hasMore?<button disabled={loading} onClick={()=>void load()}>{t('更多照片')}</button>:visibleMedia.length>0&&!loading?<span>{t('已显示全部')} · {visibleMedia.length} {t('项')}</span>:null}</div></>:page==='albums'?<>
 {permissions.editAlbums&&albums.length>withMedia.size&&<div className="mobile-album-visibility"><button aria-pressed={showEmptyAlbums}
  className={showEmptyAlbums?'primary':undefined} onClick={()=>setShowEmptyAlbums(value=>!value)}>{t('显示空相册')}</button></div>}
 <div className="album-grid">{albumRows.map(album=>{const childCount=childCounts.get(album.id)??0,child=childCount>0;return <article className="album-card" key={album.id} data-album-id={album.id}><button onClick={()=>child||album.kind==='folder'?openAlbumFolder(album.id):openScope({type:'album',id:album.id,name:album.name})}>{album.coverId?<Photo id={album.coverId} name={album.name}/>:<span className="album-placeholder"><Icon name="albums"/></span>}<strong>{album.name}</strong><small>{album.kind==='smart'?'◇ ':''}{child?`${childCount} ${t('个下级相册')}`:`${album.mediaCount} ${t('项')}`}{child?' · ›':''}</small></button>
 {permissions.editAlbums&&!album.navigationOnly&&<button className="album-more" aria-label={t('相册操作 · {0}',[album.name])} onClick={()=>setAlbumDialog(album)}><span aria-hidden="true">•••</span></button>}
 </article>;})}</div>{albumParent&&(parent?.mediaCount??0)>0&&<button className="primary view-album" onClick={()=>openScope({type:'album',id:albumParent,name:parent?.name??t('当前相册')})}>{t('当前相册')} · {t('照片')}</button>}{!albumRows.length&&!catalogLoading&&<div className="empty"><Icon name="albums"/><p>{t('还没有可查看的相册')}</p></div>}{catalogLoading&&<p className="loading" role="status">{t('正在加载…')}</p>}</>:<div className="tag-list">{tagRows(null)}{!tags.length&&!catalogLoading&&<div className="empty"><p>{t('还没有可查看的标签')}</p></div>}{catalogLoading&&<p className="loading">{t('正在加载…')}</p>}</div>}</>}</main>
 {page==='albums'&&permissions.editAlbums&&albumDialog!==undefined&&<AlbumTools album={albumDialog} parentId={albumParent} language={language} api={api} albums={albums} permissions={permissions}
  renderPhoto={row=><Photo id={row.id} name={row.name}/>} onClose={()=>setAlbumDialog(undefined)}
  onSaved={(message,deleted)=>{
   setAlbumDialog(undefined);setNotice(message);catalogCache.current.delete('albums');
   if(deleted){
    const removed=new Set([deleted]),byId=new Map(albums.map(row=>[row.id,row]));
    for(const row of albums){
     let node:Album|undefined=row;const seen=new Set<string>();
     while(node&&!seen.has(node.id)){
      if(node.id===deleted){removed.add(row.id);break;}
      seen.add(node.id);node=node.parentId?byId.get(node.parentId):undefined;
     }
    }
    if(albumParent&&removed.has(albumParent))setAlbumParent(null);
    setAlbums(old=>old.filter(row=>!removed.has(row.id)));
   }
   if(!albumDialog){setSearch('');setQuery('');}
   refreshCurrentView();
  }}/>}
 {notice&&<div role="status" className="batch-toast">{notice}</div>}
 {selecting?<div className="batch-bar">
  <strong>{t('已选 {0} 项',[picked.length])}</strong>
  <button onClick={()=>setSelected(picked.length?new Set():new Set(visibleMedia.slice(0,batchLimit).map(item=>item.id)))}>{t(picked.length?'清空':visibleMedia.length>batchLimit?'选前 100 项':'全选已加载')}</button>
  <button onClick={clearBatch}>{t('取消')}</button>
  <div className="batch-bar-operations">
   {canEdit&&<button className="primary" disabled={!picked.length} onClick={()=>setBatch({action:'edit',ids:picked})}>{t('编辑')}</button>}
   {permissions.deleteMedia&&<button className="batch-trash" disabled={!picked.length} onClick={()=>setBatch({action:'trash',ids:picked})}>{t('移入回收站')}</button>}
  </div>
 </div>:<nav className="bottom-tabs"  aria-label="Lumina">{mobilePages.map(tab=><button key={tab} className={page===tab?'active':''} aria-current={page===tab?'page':undefined} onClick={()=>navigate(tab)}><Icon name={tab}/><span>{t(tab==='library'?'图库':tab==='albums'?'相册':tab==='more'?'更多':'标签')}</span></button>)}</nav>}
 {selecting&&canEdit&&batch?.action==='edit'&&<BatchEdit ids={batch.ids} permissions={permissions} language={language} api={api} close={()=>setBatch(null)} done={message=>{clearBatch();setNotice(message);refreshCurrentView();}}/>}
 {selecting&&permissions.deleteMedia&&batch?.action==='trash'&&<div className="mobile-confirm batch-trash-confirm" role="alertdialog" aria-modal="true" aria-label={t('确认删除')} onKeyDown={event=>{if(event.key==='Escape')setBatch(null);}}>
  <div>
   <h3>{t('确认删除')}</h3>
   <p>{t('将选中的 {0} 项移入电脑回收站？已配对的实况视频会一起移入。',[batch.ids.length])}</p>
   <div className="mobile-panel-actions">
    <button autoFocus onClick={()=>setBatch(null)}>{t('取消')}</button>
    <button className="batch-trash" onClick={()=>moveToTrash(batch.ids)}>{t('确认移入回收站')}</button>
   </div>
  </div>
 </div>}
 {viewer&&<Viewer onTrash={moveToTrash} permissions={permissions} onChanged={()=>{viewerDirty.current=true;}} liveEnabled={liveEnabled} onToggleLive={()=>setLiveEnabled(value=>!value)} id={viewer} items={visibleMedia} language={language} onClose={closeViewer} onChange={setViewer} onTag={(tag)=>{viewerReturnScroll.current=undefined;closeViewer();openScope({type:'tag',id:tag.pathIds?.at(-1)??'',name:tag.name,pathIds:tag.pathIds});}} onError={fail}/>}</>;
}
type PhotoTransition={id:string;direction:'next'|'previous';offset:number;outgoing?:{src:string;width:number;height:number;transform:string}};
function Viewer({onTrash,permissions,onChanged,id,items,language,onClose,onChange,onTag,onError,liveEnabled,onToggleLive}:{onTrash:(ids:string[])=>void;permissions:MobilePermissions;onChanged:()=>void;liveEnabled:boolean;onToggleLive:()=>void;id:string;items:Media[];language:Language;onClose:()=>void;onChange:(id:string)=>void;onTag:(tag:{name:string;pathIds?:string[]})=>void;onError:(error:unknown)=>void}){
 const display=useViewerDisplay(),[uiHidden,setUIHidden]=useState(false),toggleUI=useCallback(()=>setUIHidden(value=>!value),[]);
 const t=translator(language),[details,setDetails]=useState<Media>(),[showInfo,setShowInfo]=useState(false),[zoomed,setZoomed]=useState(false);const video=useRef<HTMLVideoElement>(null),close=useRef<HTMLButtonElement>(null),touch=useRef<{x:number;y:number;down?:boolean}>(),videoTap=useRef<{x:number;y:number}>();const index=items.findIndex(item=>item.id===id),item=items[index];
 useEffect(()=>{const before=document.body.style.overflow,previous=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';close.current?.focus({preventScroll:true});return()=>{document.body.style.overflow=before;previous?.focus({preventScroll:true});};},[]);
 useEffect(()=>{setUIHidden(false);setDetails(undefined);setZoomed(false);const abort=new AbortController();void api<Media>(`/api/media/${id}/details`,{signal:abort.signal}).then(setDetails).catch(onError);const element=video.current;return()=>{abort.abort();if(element){element.pause();element.removeAttribute('src');element.load();}};},[id]);
 useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();if(display.fullRef.current)void display.leave();else onClose();}if(event.key==='ArrowRight'&&items[index+1])switchMedia(items[index+1]!.id);if(event.key==='ArrowLeft'&&items[index-1])switchMedia(items[index-1]!.id);if(event.key==='Tab'){const nodes=Array.from(document.querySelectorAll<HTMLElement>('.viewer button:not(:disabled),.viewer video')).filter(node=>getComputedStyle(node).visibility!=='hidden'&&node.getClientRects().length),at=nodes.indexOf(document.activeElement as HTMLElement);event.preventDefault();nodes[(at+(event.shiftKey?-1:1)+nodes.length)%nodes.length]?.focus();}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key);},[id,index,items,onClose,onChange]);
 const [motion,setMotion]=useState<{id:string;kind?:import('./LivePhoto').MotionKind}>();
 const [photoTransition,setPhotoTransition]=useState<PhotoTransition>();
 const photoFrame=useRef<HTMLDivElement>(null);
 const transition=photoTransition?.id===id?photoTransition:undefined;
 useEffect(()=>{setPhotoTransition(current=>current?.id===id?current:undefined);},[id]);
 function switchMedia(nextId:string){
  if(nextId===id)return;
  const next=items.findIndex(row=>row.id===nextId);
  if(next<0)return;
  if(item?.kind==='photo'&&items[next]?.kind==='photo'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const frame=photoFrame.current,plane=frame?.querySelector('.zoom-plane');
   const transform=frame?getComputedStyle(frame).transform:'none';
   const offset=transform==='none'?0:new DOMMatrixReadOnly(transform).e;
   const image=plane?.querySelector<HTMLImageElement>('.zoom-bitmap.is-ready')??plane?.querySelector<HTMLImageElement>('.zoom-placeholder');
   const outgoing=plane&&image?.complete&&image.naturalWidth?{src:image.currentSrc,width:image.clientWidth,height:image.clientHeight,transform:getComputedStyle(plane).transform}:undefined;
   setPhotoTransition({id:nextId,direction:next>index?'next':'previous',offset,outgoing});
  }else setPhotoTransition(undefined);
  onChange(nextId);
 }
 const liveKind=motion?.id===id?motion.kind:undefined;
 const dismiss=useViewerDismiss(id,display.rotated);
 const media=details?.id===id?details:item;if(!media)return null;
 function localPoint(node:HTMLElement,x:number,y:number){return viewerPoint(x,y,node.getBoundingClientRect(),node.clientWidth,node.clientHeight,display.rotated);}
 function videoDelta(start:{x:number;y:number},point:{clientX:number;clientY:number}){
  const dx=point.clientX-start.x,dy=point.clientY-start.y;
  return display.rotated?{x:dy,y:-dx}:{x:dx,y:dy};
 }
 function startVideoSwipe(event:React.TouchEvent<HTMLDivElement>){
  if(media?.kind!=='video'||(event.target as HTMLElement).closest('button')||event.target instanceof HTMLVideoElement)return;
  const point=event.touches[0];
  if(event.touches.length!==1||!point){touch.current=undefined;dismiss.release();return;}
  touch.current={x:point.clientX,y:point.clientY};
 }
 function moveVideoSwipe(event:React.TouchEvent<HTMLDivElement>){
  const start=touch.current,point=event.touches[0];
  if(!start||!point)return;
  const {x,y}=videoDelta(start,point);
  if(y>12&&y>Math.abs(x))start.down=true;
  if(start.down)dismiss.drag(y);
 }
 function endVideoSwipe(event:React.TouchEvent<HTMLDivElement>){
  const start=touch.current,point=event.changedTouches[0];
  touch.current=undefined;
  if(!start||!point)return;
  const {x,y}=videoDelta(start,point);
  if(y>90&&Math.abs(x)<70){
   dismiss.drag(y);
   dismiss.release(()=>{void display.leave();onClose();});
   return;
  }
  dismiss.release();
  if(!start.down&&Math.abs(x)>60&&Math.abs(y)<60){
   const next=items[index+(x>0?-1:1)];
   if(next)switchMedia(next.id);
  }
 }
 return <div ref={display.root} className={`viewer${display.rotated?' is-rotated':''}${display.full?' is-fullscreen':''}${uiHidden?' ui-hidden':''}`} data-ui-hidden={uiHidden} data-rotated={display.rotated} tabIndex={-1} role="dialog" aria-modal="true" aria-label={media.name}><div ref={dismiss.layer} className="viewer-surface"><header><button ref={close} aria-label={t('关闭')} onClick={()=>{void display.leave();onClose();}}><Icon name="close"/></button><span>{index+1} / {items.length}</span><div className="viewer-actions"><ViewerDisplayButtons display={display} language={language}/><button className={showInfo?'selected':''} aria-label={t('媒体信息')} aria-expanded={showInfo} onClick={()=>setShowInfo(value=>!value)}>ⓘ</button></div></header><div className="viewer-stage" onPointerDown={event=>{if(media.kind!=='video'||(event.target as HTMLElement).closest('button'))return;videoTap.current=localPoint(event.currentTarget,event.clientX,event.clientY);}} onPointerUp={event=>{if(media.kind!=='video'||!videoTap.current)return;const start=videoTap.current,p=localPoint(event.currentTarget,event.clientX,event.clientY);videoTap.current=undefined;if(Math.hypot(p.x-start.x,p.y-start.y)<12&&(uiHidden||!video.current?.paused&&p.y<event.currentTarget.clientHeight-50))toggleUI();}} onPointerCancel={()=>{videoTap.current=undefined;}} onTouchStart={startVideoSwipe} onTouchMove={moveVideoSwipe} onTouchEnd={endVideoSwipe} onTouchCancel={()=>{touch.current=undefined;dismiss.release();}}><div className="viewer-media">{media.kind==='video'?<MobileVideo key={'video:'+media.id} id={media.id} name={media.name} source={media} hdr={media.hdr} language={language} controls={!uiHidden} videoRef={video}/>:<>
 {transition?.outgoing&&<div className={'viewer-photo-slide outgoing '+transition.direction} aria-hidden="true" style={{'--photo-slide-start':transition.offset+'px'} as React.CSSProperties}>
  <div className="viewer-photo-snapshot" style={{transform:transition.outgoing.transform}}>
   <img src={transition.outgoing.src} alt="" draggable={false} width={transition.outgoing.width} height={transition.outgoing.height}/>
  </div>
 </div>}
 <div key={media.id} ref={photoFrame} className={'viewer-photo-slide'+(transition?' incoming '+transition.direction:'')} style={transition?{'--photo-slide-start':transition.offset+'px'} as React.CSSProperties:undefined} onAnimationEnd={event=>{
  if(event.target===event.currentTarget)setPhotoTransition(current=>current===transition?undefined:current);
 }}>
 <ZoomablePhoto key={'photo:'+media.id} id={media.id} name={media.name} width={media.width} height={media.height} language={language} rotated={display.rotated} onTap={toggleUI} onDismissDrag={dismiss.drag} onDismissRelease={shouldDismiss=>dismiss.release(shouldDismiss?()=>{void display.leave();onClose();}:undefined)} onZoomChange={setZoomed} toolbarRoot={dismiss.layer} onSwipe={direction=>{const next=items[index+direction];if(next)switchMedia(next.id);}}/>
 {media.hdr&&<span className="photo-hdr-badge">HDR</span>}
 <LivePhoto key={'live:'+media.id} id={media.id} enabled={liveEnabled&&!zoomed} viewer language={language} onToggle={onToggleLive} onMotion={kind=>setMotion({id,kind})}/>
 </div></>}<button className="viewer-prev" disabled={index<=0} aria-label={t('上一张')} onClick={()=>switchMedia(items[index-1]!.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button className="viewer-next" disabled={index>=items.length-1} aria-label={t('下一张')} onClick={()=>switchMedia(items[index+1]!.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div></div><div ref={display.bottom} className="viewer-bottom"><Filmstrip items={items} current={id} language={language} onChange={switchMedia} renderPhoto={item=><Photo id={item.id} name={item.name}/>}/>{showInfo&&<footer><div className="viewer-details"><p className="viewer-name">{media.name}</p><dl><div><dt>{t('文件大小')}</dt><dd>{sizeText(media.sizeBytes)}</dd></div><div><dt>{t('时间')}</dt><dd>{new Date(media.capturedAtMs??media.modifiedAtMs).toLocaleString(language)}</dd></div>{Boolean(media.width&&media.height)&&<div><dt>{t('尺寸')}</dt><dd>{media.width} × {media.height}</dd></div>}</dl><div className="viewer-tags">{details?.tags?.map(tag=><button key={JSON.stringify(tag.pathIds)??tag.name} onClick={()=>onTag(tag)}>#{tag.name}</button>)}</div>{media.canDownload&&<div className="viewer-edit-links"><a className="viewer-download" href={mediaUrl(media,'original')} download={media.name}>{t('下载原文件')}</a>{liveKind==='paired'&&<a className="viewer-download" href={'/api/media/'+id+'/live.zip'} download>{t('下载实况照片（ZIP）')}</a>}</div>}<MediaActions key={id} id={id} liveKind={liveKind} language={language} api={api} permissions={permissions} onChanged={()=>{void api<Media>(`/api/media/${id}/details`).then(setDetails).catch(onError);onChanged();}} onDeleted={()=>{setShowInfo(false);onTrash([id]);}}/></div></footer>}</div>{display.notice&&<TransientNotice message={display.notice} language={language}/>}</div></div>;
}
const sharedSecret=new URLSearchParams(location.hash.slice(1)).get('share');
createRoot(document.getElementById('root')!).render(sharedSecret?<SharedPage api={api} secret={sharedSecret}/>:<App/>);
