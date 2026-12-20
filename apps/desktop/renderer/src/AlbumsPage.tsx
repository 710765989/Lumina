import {AlbumTagField,albumTagChoiceKey,type AlbumTagChoice} from './AlbumTagField';
import {TagEditor} from './TagEditor';
import {tagSuggestionPaths} from './tag-suggestions';
import {useMemo} from 'react';
import {AlbumPrivacyDialog} from './AlbumPrivacyDialog';
import {AlbumDeleteDialog} from './AlbumDeleteDialog';
import {t,translateMessage,getLanguage} from './i18n';
import {AlbumBreadcrumbs} from './AlbumBreadcrumbs';
import {ActionButton,ActionForm} from './ActionControls';
import {usePageLocation} from './useAppNavigation';
import {CollectionMediaView,useCollectionView,type CollectionSort} from './CollectionMediaView';
import {albumsWithVisibleMedia,tagLabel} from '@lumina/contracts';
import {allowed} from './security-state';
import {userErrorMessage} from './user-error';
import {SmartExclusionsDialog} from './SmartExclusionsDialog';
import { useEffect, useLayoutEffect,useRef,useState } from 'react';
import {createPortal} from 'react-dom';
import { VirtualMediaGrid } from './VirtualMediaGrid';
import { MediaThumbnail } from './MediaThumbnail';
import { mediaAnimationProps } from './media-animation';
import {LibraryFormDialog} from './LibraryDialogs';
import { LibraryConfirmDialog } from './LibraryDialogs';
import { type Media, type Album, type Tag, type Rule } from './media-types';
import {useDismissableLayer} from './useDismissableLayer';
import { useModalEscape } from './useModalEscape';
import {filterAlbumNames,filterAlbums,isVisibleAlbum} from './album-search';
import {useMediaActivity} from './MediaActivity';

type GridProps = Omit<React.ComponentProps<typeof VirtualMediaGrid>, 'items' | 'onEndReached'>;
export type AlbumReveal = { albumId: string; mediaId: string; nonce: number };
type Props = GridProps & { revision?:number; onClear?:()=>void;onSelectMany?:(ids:Set<string>)=>void;onSortChange?:(sort:CollectionSort)=>void; albums: Album[]; tags: Tag[]; onChanged: () => Promise<void>; onMediaChange: (items: Media[]) => void; onAlbumChange: (album: Album | null) => void; onExportAlbum: (id: string) => void; onLoadMoreReady?:(load:()=>void)=>void; onDeleteJobStarted?:(id:string)=>void; onDeleted:(ids:string[])=>void; albumReveal?: AlbumReveal | null };
const emptyRule = (): Rule => ({ relation: 'AND', tags: [], notTags: [], excludedMediaIds: [] });

export function AlbumsPage({ revision=0,onClear,onSelectMany,onSortChange,albums, tags, onChanged, onMediaChange, onAlbumChange, onExportAlbum, onLoadMoreReady, onDeleteJobStarted, onDeleted, albumReveal, ...grid }: Props) {
  const pageActive=useMediaActivity();
  const [activeId, setActiveId] = useState<string | null>(null);
  const savedSettings=useCollectionView('albums',activeId);
  const filters={searchLanguage:getLanguage(),...savedSettings.filters};
  const settings={...savedSettings,filters,filterKey:JSON.stringify(filters)};
  const [stats,setStats]=useState<{total:number;photo:number;video:number}>();
  useEffect(()=>{onSortChange?.({...settings.filters,sortBy:settings.sortBy,sort:settings.sort});},[settings.sortBy,settings.sort,settings.filterKey,onSortChange]);
  useEffect(()=>{onClear?.();},[activeId,settings.filterKey]);
  const [items, setItems] = useState<Media[]>([]);
  const [editor, setEditor] = useState<Album | 'smart' | null>(null);
  const [folderEditor,setFolderEditor]=useState<Album|'create'|null>(null);
  const [deleting, setDeleting] = useState<Album | null>(null);
  const [privacyAction,setPrivacyAction]=useState<{album:Album;encrypt:boolean}|null>(null),[showHidden,setShowHidden]=useState(false);

  const [actionMenu,setActionMenu]=useState<{album:Album;x:number;y:number}|null>(null);
  const [exclusions,setExclusions]=useState<Album|null>(null);

  const [query, setQuery] = useState('');
  const [showEmpty,setShowEmpty]=useState(false);
  const [childQuery,setChildQuery]=useState('');
  const navigateAlbum=(id:string|null)=>{revealRequest.current=null;setRevealTarget(null);setChildQuery('');setActiveId(id);};
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [startOffset,setStartOffset]=useState(0);
  const [error, setError] = useState('');
  const request = useRef(0); const pending = useRef(false);const loadedScope=useRef('');
  const revealRequest = useRef<AlbumReveal | null>(null);
  const [revealTarget,setRevealTarget]=useState<AlbumReveal|null>(null);
  const summaryFrame=useRef<number>();
  useEffect(()=>{if(!pageActive){revealRequest.current=null;setRevealTarget(null);}},[pageActive]);
  useEffect(()=>{
    if(!albumReveal)return;
    revealRequest.current=albumReveal;
    setRevealTarget(null);setChildQuery('');setQuery('');setShowHidden(false);setActionMenu(null);
    // Reveal must not be blocked by an old search in the destination album.
    settings.setFilters(settings.filters.searchLanguage?{searchLanguage:settings.filters.searchLanguage}:{});
    if(activeId!==albumReveal.albumId)setActiveId(albumReveal.albumId);
  },[albumReveal?.nonce]);
  useEffect(()=>{const home=(event:Event)=>{if((event as CustomEvent).detail==='albums'){revealRequest.current=null;setRevealTarget(null);setActiveId(null);setQuery('');setShowHidden(false);setActionMenu(null);}};window.addEventListener('lumina-page-home',home);return()=>{window.removeEventListener('lumina-page-home',home);};},[]);
  useEffect(()=>setChildQuery(''),[activeId]);
  const active = albums.find((album) => album.id === activeId) ?? null;
  useEffect(()=>{if(activeId&&!albums.some(album=>album.id===activeId))setActiveId(null);},[activeId,albums]);
  useEffect(()=>{const back=(event:Event)=>{if((event as CustomEvent).detail==='albums')navigateAlbum(active?.parentId??null);};window.addEventListener('lumina-page-back',back);return()=>window.removeEventListener('lumina-page-back',back);},[active]);
  useEffect(() => { onAlbumChange(active); }, [activeId, albums, onAlbumChange]);
  async function load(reset: boolean, quiet=false,reveal?:AlbumReveal) {
    if (!activeId || active?.kind==='folder' || pending.current && !reset) return;
    const version = reset ? ++request.current : request.current;
    pending.current = true; if(!quiet)setLoading(true); setError('');
    const scope=`${activeId}:${settings.sortBy}:${settings.sort}:${settings.filterKey}`;
    if(reset&&loadedScope.current!==scope){setStats(undefined);setItems([]);onMediaChange([]);}
    try {
      if(reveal){
        const result=await window.lumina.command({type:'albums.reveal',id:activeId,mediaId:reveal.mediaId,sortBy:settings.sortBy,sort:settings.sort}) as {items:Media[];offset:number;hasMore:boolean;found:boolean};
        if(request.current!==version)return;
        loadedScope.current=scope;setStartOffset(result.offset);setItems(result.items);onMediaChange(result.items);setMore(result.hasMore);
        revealRequest.current=null;if(result.found)setRevealTarget(reveal);
        // Counts do not block target rendering or trigger preceding-page reads.
        cancelAnimationFrame(summaryFrame.current??0);
        summaryFrame.current=requestAnimationFrame(()=>{void window.lumina.command({type:'albums.filteredStats',id:activeId,...settings.filters}).then(summary=>{if(request.current===version)setStats(summary);}).catch(()=>{});});
        return;
      }
      const offset=reset?(loadedScope.current===scope?startOffset:0):startOffset+items.length;
      const target=reset && loadedScope.current===scope?Math.max(200,items.length):200;
      const rows: Media[] = []; let lastSize = 0; let limit = 200;
      do { limit = Math.min(1000,target-rows.length); const batch: Media[] = await window.lumina.command({ type: 'albums.media',...settings.filters,sortBy:settings.sortBy,sort:settings.sort, id: activeId, limit, offset: offset+rows.length }); rows.push(...batch); lastSize = batch.length; if (batch.length < limit) break; } while (rows.length < target);
      if (request.current !== version) return;
      if(reset){
        cancelAnimationFrame(summaryFrame.current??0);
        // Commit the first media page before starting its full count. A slow
        // summary must not keep already loaded thumbnails behind a spinner.
        summaryFrame.current=requestAnimationFrame(()=>{summaryFrame.current=undefined;if(request.current!==version)return;
          void window.lumina.command({type:'albums.filteredStats',id:activeId,...settings.filters}).then(summary=>{if(request.current===version)setStats(summary);}).catch(reason=>{if(request.current===version)setError(userErrorMessage(reason));});
        });
      }
      loadedScope.current=scope;if(reset)setStartOffset(offset);const next = reset ? rows : [...items, ...rows];
      // A new scope may have cleared state after this request captured `items`.
      // Compare against current state so equal results still refill that scope.
      setItems(current=>JSON.stringify(next)===JSON.stringify(current)?current:next);onMediaChange(next);setMore(lastSize === limit);
    } catch (reason) { if(request.current===version){revealRequest.current=null;setError(userErrorMessage(reason));} } finally { if (request.current === version) { pending.current = false; setLoading(false); } }
  }
  useEffect(() => {
    if(!pageActive)return;
    if(!activeId || active?.kind==='folder'){setItems([]);setStartOffset(0);onMediaChange([]);return;}
    const target=revealRequest.current;
    if(target && (activeId!==target.albumId || Object.keys(settings.filters).some(key=>key!=='searchLanguage')))return;
    const scope=`${activeId}:${settings.sortBy}:${settings.sort}:${settings.filterKey}`;
    if(target && loadedScope.current===scope && items.some(item=>item.id===target.mediaId)){
      revealRequest.current=null;setRevealTarget(target);
    }else void load(true,!target && loadedScope.current===scope&&items.length>0,target??undefined);
    return()=>{request.current++;pending.current=false;cancelAnimationFrame(summaryFrame.current??0);};
  },[activeId,albums,settings.sortBy,settings.sort,settings.filterKey,albumReveal?.nonce,revision,pageActive]);
  useEffect(()=>{onLoadMoreReady?.(()=>{if(more)void load(false);});return()=>onLoadMoreReady?.(()=>{});},[onLoadMoreReady,more,items,activeId,startOffset,settings.sortBy,settings.sort,settings.filterKey]);
  async function loadPrevious(){
    if(!activeId || !startOffset || pending.current || revealTarget)return;
    const version=request.current,offset=Math.max(0,startOffset-200);pending.current=true;
    try{
      const rows=await window.lumina.command({type:'albums.media',id:activeId,...settings.filters,sortBy:settings.sortBy,sort:settings.sort,offset,limit:startOffset-offset}) as Media[];
      if(request.current!==version)return;
      setStartOffset(offset);const next=[...rows,...items];setItems(next);onMediaChange(next);
    }catch(reason){if(request.current===version)setError(userErrorMessage(reason));}
    finally{if(request.current===version)pending.current=false;}
  }

  const refresh = async () => { await onChanged(); };
  const eligibleAlbums=useMemo(()=>albums.filter(isVisibleAlbum),[albums]);
  const withMedia=useMemo(()=>albumsWithVisibleMedia(eligibleAlbums),[eligibleAlbums]);
  const canManageEmpty=allowed('admin');
  const visibleAlbums=useMemo(()=>(showEmpty&&canManageEmpty)?eligibleAlbums:eligibleAlbums.filter(album=>withMedia.has(album.id)),[eligibleAlbums,withMedia,showEmpty,canManageEmpty]);
  const visibleIds=useMemo(()=>new Set(visibleAlbums.map(album=>album.id)),[visibleAlbums]);
  useEffect(()=>{
    if(!active||visibleIds.has(active.id))return;
    let parent=active.parentId??null;
    const seen=new Set<string>([active.id]);
    while(parent&&!visibleIds.has(parent)&&!seen.has(parent)){
      seen.add(parent);
      parent=albums.find(album=>album.id===parent)?.parentId??null;
    }
    navigateAlbum(parent&&visibleIds.has(parent)?parent:null);
  },[active,albums,visibleIds]);
  usePageLocation('albums',{id:activeId},location=>{navigateAlbum(location?.id&&visibleIds.has(location.id)?location.id:null);setActionMenu(null);},async()=>{await onChanged();if(activeId)await load(true);});
  const childAlbums=active?filterAlbums(visibleAlbums,'',activeId):[];
  const filtered = showHidden?filterAlbumNames(albums.filter(album=>album.hiddenByAlbum),query):filterAlbums(visibleAlbums,active?childQuery:query,activeId);
  return <section className={`content organization-page${active&&active.kind!=='folder'?' album-media-page':''}`}>
    <div className="section-head"><div className="album-page-heading">{active?.kind === 'smart' && <span className="smart-badge">{t("智能相册")}</span>}<h2>{active?.name ?? t("相册")}</h2>{active?.parentId && <AlbumBreadcrumbs albums={albums} activeId={active.id} onNavigate={navigateAlbum}/>}<p title={active?.description}>{active?.description || (active ? t("暂无描述") : t("{0} 个相册", [visibleAlbums.length]))}</p></div><div className="section-actions">
      {canManageEmpty&&!showHidden&&eligibleAlbums.length>withMedia.size&&<ActionButton className={showEmpty?'primary':'ghost'}
        aria-pressed={showEmpty} onClick={()=>setShowEmpty(value=>!value)}>{t('显示空相册')}</ActionButton>}
      {!active&&<ActionButton permission="manageHiddenMedia" className="ghost" onClick={()=>{setShowHidden(value=>!value);setQuery('');}}>{showHidden?t('返回'):t('隐藏的相册 · {0}',[albums.filter(album=>album.hiddenByAlbum).length])}</ActionButton>}{active ? <><ActionButton className="ghost" onClick={() => navigateAlbum(active.parentId??null)}>{t("返回")}</ActionButton>{active.kind==='smart' && <ActionButton className="ghost" onClick={()=>setExclusions(active)}>{t("管理排除项 ·")}{active.rule?.excludedMediaIds.length??0}</ActionButton>}<ActionButton className="ghost album-more-trigger" aria-label={t("相册更多操作")} onClick={event=>{event.stopPropagation();const rect=event.currentTarget.getBoundingClientRect();setActionMenu({album:active,x:rect.right,y:rect.bottom+6});}}>···</ActionButton></>
      : null}{(!active||active.kind!=='smart') && <><ActionButton className="ghost" onClick={()=>setFolderEditor('create')}>{t("+新建文件夹")}</ActionButton><ActionButton className="primary" onClick={()=>setEditor('smart')}>{t("+新建智能相册")}</ActionButton></>}
    </div></div>
    {active?.kind==='smart' && <div className="smart-album-rule-summary" aria-label={t("当前管理标签")}><div><span className="smart-rule-label">{t("管理标签")}</span>{(active.rule?.tags.length||active.rule?.tagFilters?.length)?<><small className="smart-rule-relation">{active.rule.relation==='AND'?t("同时满足"):t("满足任一")}</small>{[...active.rule.tags,...(active.rule.tagFilters??[]).map(filter=>JSON.stringify(filter))].map(id=>{const filter=id.startsWith('{')?JSON.parse(id):undefined;const tag=tags.find(tag=>tag.id===(filter?.tagId??id));return <span className="smart-rule-pill" key={id} title={tag?.path}>#{filter?.pathIds?filter.pathIds.map((id:string)=>tags.find(tag=>tag.id===id)?.name??t("已删除标签")).join(" > "):tag?tagLabel(tag):t("已删除标签")}</span>;})}</>:<span className="dialog-hint">{t("暂无管理标签")}</span>}</div>{Boolean(active.rule?.notTags.length||active.rule?.notTagFilters?.length) && <div><span className="smart-rule-label">{t("排除标签")}</span>{[...active.rule!.notTags,...(active.rule?.notTagFilters??[]).map(filter=>JSON.stringify(filter))].map(id=>{const filter=id.startsWith('{')?JSON.parse(id):undefined;const tag=tags.find(tag=>tag.id===(filter?.tagId??id));return <span className="smart-rule-pill excluded" key={id} title={tag?.path}>#{filter?.pathIds?filter.pathIds.map((id:string)=>tags.find(tag=>tag.id===id)?.name??t("已删除标签")).join(" > "):tag?tagLabel(tag):t("已删除标签")}</span>;})}</div>}</div>}
    {error && <p role="alert" className="form-error">{translateMessage(error)}</p>}
    {(!active || childAlbums.length>0 || active.kind==='folder') && <div className={`album-browser${active&&active.kind!=='folder'?' album-children-browser':''}`}>
      {!active && <input className="organization-search" aria-label={t("搜索相册")} value={query} onChange={event=>setQuery(event.target.value)} placeholder={t("搜索相册名称…")}/>}
      {active && <div className="album-children-toolbar"><p className="album-children-heading">{t("下级相册 ·")}{childAlbums.length}</p><input type="search" className="organization-search" aria-label={t("搜索子相册")} placeholder={t("搜索子相册名称…")} value={childQuery} onChange={event=>setChildQuery(event.target.value)}/></div>}
      <div className="album-card-grid" aria-label={active?t("子相册"):t("相册搜索结果")}>{!filtered.length && <p className="dialog-hint" role="status">{(active?childQuery:query).trim()?t("没有匹配的相册"):t("文件夹暂无相册，可在右上角新建。")}</p>}{filtered.map(album=><article data-album-id={album.id} key={album.id} className="album-cover-card list-card clickable" onClick={()=>{if(!showHidden)navigateAlbum(album.id);}}>
        <div className="album-cover">{album.kind==='folder'?<span className="album-folder-icon" aria-label={t("相册文件夹")}>▱</span>:album.cover && album.mediaCount!==0?<MediaThumbnail key={album.cover.id} id={album.cover.id} kind={album.cover.kind} source={window.lumina.mediaUrl('thumbnail',album.cover.id)} {...mediaAnimationProps(album.cover)}/>:<span aria-label={t("相册暂无媒体")}>▱</span>}</div>
        <div className="album-caption"><div className="album-card-heading"><div className="album-card-title"><strong title={album.name}>{album.name}</strong>{album.kind==='smart'&&<span className="smart-badge">{t("智能")}</span>}{album.kind==='folder'&&<span className="smart-badge">{t("文件夹")}</span>}</div><ActionButton className="icon-button album-card-more" aria-label={t("相册操作 {0}", [album.name])} onClick={event=>{event.stopPropagation();const rect=event.currentTarget.getBoundingClientRect();setActionMenu({album,x:rect.right,y:rect.bottom+6});}}>···</ActionButton></div><p title={album.description||t("暂无描述")}>{album.description||t("暂无描述")}</p>
        {album.kind==='smart'&&<div className="album-card-tags" aria-label={t("相册管理标签")}>{[...(album.rule?.tags??[]),...(album.rule?.tagFilters??[]).map(filter=>JSON.stringify(filter))].map(id=>{const filter=id.startsWith('{')?JSON.parse(id):undefined;const tag=tags.find(tag=>tag.id===(filter?.tagId??id));return <span className="smart-rule-pill" key={id} title={tag?.path}>#{filter?.pathIds?filter.pathIds.map((id:string)=>tags.find(tag=>tag.id===id)?.name??t("已删除标签")).join(" > "):tag?tagLabel(tag):t("已删除标签")}</span>;})}{[...(album.rule?.notTags??[]),...(album.rule?.notTagFilters??[]).map(filter=>JSON.stringify(filter))].map(id=>{const filter=id.startsWith('{')?JSON.parse(id):undefined;const tag=tags.find(tag=>tag.id===(filter?.tagId??id));return <span className="smart-rule-pill excluded" key={id}>{t("排除 #")}{tag?tagLabel(tag):t("已删除标签")}</span>;})}</div>}
        <small>{album.kind==='folder'?t("{0} 个下级相册", [visibleAlbums.filter(child=>child.parentId===album.id).length]):t("{0} 项", [album.mediaCount??0])}</small></div>
      </article>)}</div>
    </div>}
    {active && active.kind!=='folder' && <CollectionMediaView startOffset={startOffset} onStartReached={()=>void loadPrevious()} searchKey={`${activeId}:${albumReveal?.nonce??0}`} revealMedia={revealTarget?.albumId===activeId?{id:revealTarget.mediaId,nonce:revealTarget.nonce}:null} onRevealMedia={id=>{setRevealTarget(null);onSelectMany?.(new Set([id]));}} selectionSource={{scope:'album',id:activeId,...settings.filters,sortBy:settings.sortBy,sort:settings.sort}} tagRevision={tags} {...grid} settings={settings} tags={tags} summary={stats} onClear={onClear} onSelectMany={onSelectMany} windowKey={`${activeId}:${settings.sortBy}:${settings.sort}:${settings.filterKey}`} items={items} hasMore={more} loadingMore={loading} onEndReached={()=>{if(more)void load(false);}} empty={<div className="empty compact"><h3>{loading?t("正在加载…"):t("相册暂无媒体")}</h3><p>{active.kind==='smart'?t("编辑标签规则以匹配媒体。"):t("在图库选择照片或视频后，点击“加入相册”。")}</p></div>}/>}
    {actionMenu && <AlbumActionMenu hidden={Boolean(actionMenu.album.hiddenByAlbum)} onHide={()=>{setPrivacyAction({album:actionMenu.album,encrypt:false});setActionMenu(null);}} onEncrypt={()=>{setPrivacyAction({album:actionMenu.album,encrypt:true});setActionMenu(null);}} folder={actionMenu.album.kind==='folder'} x={actionMenu.x} y={actionMenu.y} onClose={()=>setActionMenu(null)} onExport={()=>{const id=actionMenu.album.id;setActionMenu(null);onExportAlbum(id);}} onEdit={()=>{if(actionMenu.album.kind==='folder')setFolderEditor(actionMenu.album);else setEditor(actionMenu.album);setActionMenu(null);}} onDelete={()=>{setDeleting(actionMenu.album);setActionMenu(null);}}/>}
    {privacyAction&&<AlbumPrivacyDialog album={privacyAction.album} encrypt={privacyAction.encrypt} onClose={()=>setPrivacyAction(null)} onChanged={refresh}/>}
    {exclusions && <SmartExclusionsDialog album={exclusions} onClose={()=>setExclusions(null)} onChanged={refresh}/>}
    {editor && <AlbumEditor key={typeof editor==='object'?editor.id:'new'} album={editor} albums={albums} parentId={activeId} tags={tags} onClose={() => setEditor(null)} onSaved={refresh} />}
    {folderEditor && <AlbumFolderDialog folder={folderEditor} albums={albums} parentId={activeId} onClose={()=>setFolderEditor(null)} onSaved={refresh}/>}
    {deleting && <AlbumDeleteDialog id={deleting.id} onClose={()=>setDeleting(null)} onDeleteJobStarted={onDeleteJobStarted} onDeleted={ids=>{
      setDeleting(null);
      if(activeId&&ids.includes(activeId))navigateAlbum(deleting.parentId??null);
      onDeleted(ids);
    }}/>}
  </section>;
}

function AlbumActionMenu({folder=false,hidden=false,onHide,onEncrypt,x,y,onClose,onExport,onEdit,onDelete}:{hidden?:boolean;onHide:()=>void;onEncrypt:()=>void;folder?:boolean;x:number;y:number;onClose:()=>void;onExport:()=>void;onEdit:()=>void;onDelete:()=>void}){
  const ref=useRef<HTMLDivElement>(null);useDismissableLayer(true,onClose,[ref]);
  useLayoutEffect(()=>{const node=ref.current;if(!node)return;const rect=node.getBoundingClientRect();node.style.left=`${Math.max(8,Math.min(x-rect.width,innerWidth-rect.width-8))}px`;node.style.top=`${Math.max(8,Math.min(y,innerHeight-rect.height-8))}px`;node.querySelector<HTMLButtonElement>('button')?.focus();},[x,y]);
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();onClose();}};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[onClose]);
  return createPortal(<div ref={ref} className="album-action-menu" role="menu" aria-label={t("相册操作")} style={{left:x,top:y}} onClick={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();const buttons=Array.from(ref.current!.querySelectorAll('button'));buttons[(buttons.indexOf(event.target as HTMLButtonElement)+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus();}}}>{!folder && <ActionButton type="button" role="menuitem" onClick={onExport}>{t("导出相册")}</ActionButton>}<ActionButton type="button" role="menuitem" onClick={onEdit}>{folder?t("编辑文件夹"):t("编辑相册")}</ActionButton><ActionButton type="button" role="menuitem" permission="manageHiddenMedia" onClick={onHide}>{hidden?t("取消隐藏相册"):t("隐藏相册")}</ActionButton><ActionButton type="button" role="menuitem" permission="admin" onClick={onEncrypt}>{t("加密相册")}</ActionButton><ActionButton type="button" role="menuitem" onClick={onDelete}>{folder?t("删除文件夹"):t("删除相册")}</ActionButton></div>,document.body);
}

type AlbumTagSlot='ordinary'|'include'|'exclude';
type AlbumTagCreation={slot:AlbumTagSlot;name:string;parent?:Tag};

function AlbumEditor({ album, albums,parentId:initialParentId,tags, onClose, onSaved }: { album: Album | 'smart';albums:Album[];parentId:string|null; tags: Tag[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const existing = typeof album === 'object' ? album : null;
  const [parentId,setParentId]=useState<string|null>(existing?(existing.parentId??null):initialParentId);
  const managed=Boolean(existing?.description.startsWith(t("目录相册 · ")));
  const [smart,setSmart]=useState(existing?existing.kind==='smart':true);
  const [name, setName] = useState(existing?.name ?? ''); const [description, setDescription] = useState(existing?.description ?? '');
  const [rule, setRule] = useState<Rule>(existing?.rule ?? emptyRule());
  const [tagPaths,setTagPaths]=useState<string[][]>(existing?.tagPaths??[]);
  const [tagIds, setTagIds] = useState<string[]>(existing?.tagIds ?? []);
  const [addedTags,setAddedTags]=useState<Tag[]>([]);
  const catalog=useMemo(()=>[...new Map([...tags,...addedTags].map(tag=>[tag.id,tag])).values()],[tags,addedTags]);
  const [tagQueries,setTagQueries]=useState<Record<AlbumTagSlot,string>>({ordinary:'',include:'',exclude:''});
  const [createTag,setCreateTag]=useState<AlbumTagCreation|null>(null);
  const [coverId, setCoverId] = useState<string | null>(existing?.manualCoverMediaId ?? null);
  const [coverEdited, setCoverEdited] = useState(false); const [coverImage, setCoverImage] = useState(existing?.cover);
  const [defaultCover,setDefaultCover]=useState<Media|null>(null);
  useEffect(()=>{
    if(!existing||!coverEdited||coverId!==null)return;
    let valid=true;
    const timer=window.setTimeout(()=>{
      void window.lumina.command({type:'albums.defaultCover',id:existing.id,...(smart?{rule}:{})})
        .then(item=>{if(valid)setDefaultCover(item);}).catch(()=>{if(valid)setDefaultCover(null);});
    },200);
    return()=>{valid=false;window.clearTimeout(timer);};
  },[existing?.id,smart,rule,coverEdited,coverId]);
  const shownCover=coverEdited && coverId===null ? defaultCover : coverImage;
  const [preview, setPreview] = useState<any>(null); const [calculating, setCalculating] = useState(false);
  const [previewEpoch,setPreviewEpoch]=useState(0);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [picker, setPicker] = useState(false);
  const dialogRef=useModalEscape<HTMLFormElement>(onClose,busy||Boolean(createTag));
  const revision = useRef(0);
  useEffect(() => {
    if (!smart) return; const version = ++revision.current; setPreview(null); setCalculating(true);
    const timer = setTimeout(() => {
      if (!(rule.tags.length||rule.tagFilters?.length)) { setCalculating(false); return; }
      void window.lumina.command({ type: 'smart.preview', id: existing?.id, rule }).then((result) => { if (revision.current === version) { setPreview(result); setError(''); } }).catch((reason) => { if (revision.current === version) setError(userErrorMessage(reason)); }).finally(() => { if (revision.current === version) setCalculating(false); });
    }, 200); return () => { clearTimeout(timer); revision.current++; };
  }, [rule, smart, existing?.id,previewEpoch]);
  const ordinary:AlbumTagChoice[]=[
    ...tagIds.map(tagId=>({tagId,legacy:true})),
    ...tagPaths.map(pathIds=>({tagId:pathIds.at(-1)!,pathIds})),
  ];
  const selectedFor=(slot:AlbumTagSlot):AlbumTagChoice[]=>{
    if(slot==='ordinary')return ordinary;
    const legacy=slot==='include'?rule.tags:rule.notTags;
    const filters=slot==='include'?rule.tagFilters:rule.notTagFilters;
    return [...legacy.map(tagId=>({tagId,legacy:true})),...filters??[]];
  };
  function updateTags(slot:AlbumTagSlot,choices:AlbumTagChoice[]){
    const legacy=choices.filter(row=>row.legacy).map(row=>row.tagId);
    if(slot==='ordinary'){
      setTagIds(legacy);
      setTagPaths(choices.flatMap(choice=>choice.pathIds?[choice.pathIds]:[]));
      return;
    }
    const filters=choices.filter(row=>!row.legacy).map(({tagId,pathIds,exact})=>({tagId,pathIds,exact}));
    setRule(current=>slot==='include'?{...current,tags:legacy,tagFilters:filters}
      :{...current,notTags:legacy,notTagFilters:filters});
  }
  function updateQuery(slot:AlbumTagSlot,query:string){setTagQueries(current=>({...current,[slot]:query}));}
  async function selectCreatedTag(created:{id?:string;name?:string},request:AlbumTagCreation){
    try{
      const rows:Tag[]=await window.lumina.command({type:'tags.list'});
      const tag=rows.find(row=>row.id===created.id&&!row.directory&&!row.catalogHidden&&!row.blocked);
      if(!tag)return;
      setAddedTags(current=>[...current.filter(row=>row.id!==tag.id),tag]);
      const paths=tagSuggestionPaths(rows).filter(row=>row.id===tag.id);
      const parentPath=request.parent?.pathIds;
      const selected=parentPath?paths.find(row=>row.pathIds.length===parentPath.length+1
        &&parentPath.every((id,index)=>row.pathIds[index]===id)):undefined;
      const pathIds=selected?.pathIds??(paths.length===1?paths[0]!.pathIds:undefined);
      if(pathIds){
        const choices=selectedFor(request.slot);
        const choice:AlbumTagChoice={tagId:tag.id,pathIds};
        if(!choices.some(row=>albumTagChoiceKey(row)===albumTagChoiceKey(choice)))updateTags(request.slot,[...choices,choice]);
      }
      updateQuery(request.slot,pathIds?'':tag.name);
    }catch(reason){setError(userErrorMessage(reason));}
  }
  function tagField(slot:AlbumTagSlot,label:string){
    return <AlbumTagField label={label} tags={catalog} selected={selectedFor(slot)} query={tagQueries[slot]}
      onQuery={query=>updateQuery(slot,query)} onChange={choices=>updateTags(slot,choices)}
      onCreate={(name,parent)=>setCreateTag({slot,name,parent})} ordinaryOnly={slot==='ordinary'} disabled={busy||Boolean(createTag)}/>;
  }
  return <div className="dialog-backdrop"><ActionForm ref={dialogRef} className="tag-dialog album-editor" role="dialog" aria-modal="true" aria-label={existing ? t("编辑相册") : smart ? t("新建智能相册") : t("新建相册")} onSubmit={async (event) => {
    event.preventDefault(); if (busy||createTag) return; if (!name.trim()) { setError(t("请输入相册名称")); return; }
    setBusy(true); setError('');
    try {
      if (smart) await window.lumina.command({ type: 'smart.save', id: existing?.id, name, description,...(!managed?{parentId}:{}), rule, revision: preview?.revision ?? '', ...(coverEdited ? { coverMediaId: coverId } : {}) });
      else await window.lumina.command({ type: 'albums.edit', id: existing?.id, name, description,...(!managed?{parentId}:{}), tagIds,tagPaths, ...(coverEdited ? { coverMediaId: coverId } : {}) });
      await onSaved(); onClose();
    } catch (reason) { setError(userErrorMessage(reason)); if(userErrorMessage(reason).includes(t("匹配结果已变化")))setPreview(null); } finally { setBusy(false); }
  }}><div className="dialog-head"><div>{smart && <span className="smart-badge">{t("智能相册")}</span>}<strong>{existing ? t("编辑相册") : smart ? t("新建智能相册") : t("新建相册")}</strong></div><ActionButton type="button" className="icon-button" disabled={busy} onClick={onClose}>×</ActionButton></div>
    <div className="library-fields"><label>{t("相册名称")}<input autoFocus value={name} maxLength={200} onChange={(event) => setName(event.target.value)} /></label><label>{t("所在文件夹")}<select aria-label={t("相册所在文件夹")} value={parentId??''} disabled={managed} onChange={event=>setParentId(event.target.value||null)}><option value="">{t("相册首页")}</option>{albumParentOptions(albums,existing?.id).map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</select></label><label>{t("相册描述")}<textarea aria-label={t("相册描述")} value={description} maxLength={2000} rows={3} onChange={(event) => setDescription(event.target.value)} /></label>
      {existing && <div className="editor-cover"><div><small>{t("当前封面 ·")}{(coverEdited ? coverId !== null : existing.coverMode === 'manual') ? t("已指定") : t("自动 · 最新照片")}</small>{shownCover && <img src={window.lumina.mediaUrl('thumbnail', shownCover.id)} alt={t("当前封面")} />}<ActionButton type="button" className="ghost" onClick={() => { setCoverId(null); setCoverEdited(true); setCoverImage(existing.cover); }}>{t("恢复默认封面")}</ActionButton></div><ActionButton type="button" className="ghost" onClick={() => setPicker(true)}>{t("设置封面")}</ActionButton></div>}
      <label className="check-label album-type-choice"><input type="checkbox" checked={smart} disabled={busy || Boolean(existing)} onChange={()=>setSmart(true)}/>{t("创建智能相册")}</label>
      {smart && <><label>{t("满足以下标签")}</label>{tagField('include',t('搜索包含标签'))}<label>{t("标签关系")}<select value={rule.relation} onChange={(event) => setRule({ ...rule, relation: event.target.value as Rule['relation'] })}><option value="AND">{t("AND · 同时满足")}</option><option value="OR">{t("OR · 满足任一")}</option></select></label><details className="album-exclude-section"><summary>{t("排除标签")}{(rule.notTags.length+(rule.notTagFilters?.length??0))>0 && <small>{t("· 已选择")}{rule.notTags.length+(rule.notTagFilters?.length??0)}{t("个")}</small>}</summary>{tagField('exclude',t('搜索排除标签'))}</details>
        {rule.excludedMediaIds.length > 0 && <p>{t("另排除")}{rule.excludedMediaIds.length}{t("项媒体")}<ActionButton className="ghost" type="button" onClick={() => setRule({ ...rule, excludedMediaIds: [] })}>{t("清除媒体排除项")}</ActionButton></p>}
        <p className="dialog-hint">{t("规则实时匹配；选择父标签时包含全部后代标签的媒体。智能相册不能手动加入照片。")}</p><ActionButton type="button" className="ghost" disabled={busy || calculating || !(rule.tags.length||rule.tagFilters?.length)} onClick={()=>setPreviewEpoch((value)=>value+1)}>{t("重新计算预览")}</ActionButton>
        <div className="rule-preview" aria-live="polite"><p className="preview-status">{calculating?t("正在计算变更预览…"):preview?t("当前匹配 {0} 项", [preview.total]):t("请选择至少一个标签")}</p><p>{t("新增标签预计 +")}{preview?.added ?? '—'}{t("项")}</p><PreviewSamples items={preview?.addedSamples ?? []}/><p>{t("移除标签预计 −")}{preview?.removed ?? '—'}{t("项")}</p><PreviewSamples items={preview?.removedSamples ?? []}/></div>
        {existing?.manualCoverMediaId && <p className="dialog-hint">{preview?.coverRetained === false ? t("当前封面不再符合新规则，保存后将回退到最新匹配照片。") : t("规则改变后封面不再匹配时，会回退为最新匹配照片。")}</p>}
      </>}<label className="check-label album-type-choice"><input type="checkbox" checked={!smart} disabled={busy || Boolean(existing)} onChange={()=>setSmart(false)}/>{t("普通相册")}</label>      {!smart && <div className="ordinary-album-options" role="region" aria-label={t("普通相册标签")}><label>{t("相册标签")}</label><p className="dialog-hint">{t("为相册内所有媒体增加普通标签，目录标签由目录设置管理。")} {t('移除设置中的标签后，已经写入媒体的标签会保留。')}</p>{tagField('ordinary',t('搜索相册标签'))}</div>}{error && <p className="form-error" role="alert">{translateMessage(error)}</p>}
    </div><div className="dialog-footer library-dialog-actions"><ActionButton type="button" className="ghost" disabled={busy} onClick={onClose}>{t("取消")}</ActionButton><ActionButton type="submit" className="primary" disabled={busy || Boolean(smart && (calculating || !preview))}>{busy ? t("保存中…") : t("保存")}</ActionButton></div>
  </ActionForm>{createTag&&<TagEditor tag="create" initialName={createTag.name} parentId={createTag.parent?.id}
    tags={catalog.filter(tag=>!tag.blocked&&!tag.catalogHidden&&!tag.directory)} onClose={()=>setCreateTag(null)}
    onSaved={result=>selectCreatedTag(result,createTag)}/>}
  {picker && existing && <CoverPicker key={existing.id} album={existing} rule={smart ? rule : undefined} initialSelection={coverId} onSelect={(id,media) => { setCoverId(id); setCoverImage(media ?? existing.cover); setCoverEdited(true); }} onClose={() => setPicker(false)} onSaved={onSaved} />}</div>;
}
function PreviewSamples({ items }: { items: Media[] }) { return <div className="preview-samples">{Array.from({length:5},(_,index)=>items[index]?<img key={items[index]!.id} src={window.lumina.mediaUrl('thumbnail',items[index]!.id)} alt={t("变更预览")}/>:<span className="sample-placeholder" aria-hidden="true" key={`empty-${index}`}/>)}</div>; }

function CoverCandidateGrid({ items, selected, onSelect, onEnd }: { items: Media[]; selected: string | null; onSelect: (id: string) => void; onEnd: () => void }) {
  const [scrollTop,setScrollTop] = useState(0); const first = Math.max(0,Math.floor(scrollTop/112)-2); const last = Math.min(Math.ceil(items.length/3),first+9);
  const rows: Media[][] = []; for (let index=first;index<last;index++) rows.push(items.slice(index*3,index*3+3));
  return <div className="cover-candidates" onScroll={(event) => { const node=event.currentTarget; setScrollTop(node.scrollTop); if (node.scrollTop+node.clientHeight>node.scrollHeight-200) onEnd(); }}><div className="cover-grid-canvas" style={{height:Math.ceil(items.length/3)*112}}>{rows.map((row,index) => <div className="cover-grid-row" key={first+index} style={{top:(first+index)*112}}>{row.map((item) => <ActionButton key={item.id} className={selected===item.id?'selected':''} title={item.absolutePath.split(/[\\/]/u).pop()} onClick={() => onSelect(item.id)}><img src={window.lumina.mediaUrl('thumbnail',item.id)} alt={t("封面候选")} onError={(event) => { event.currentTarget.style.visibility='hidden'; }} /></ActionButton>)}</div>)}</div></div>;
}

function CoverPicker({ album, rule, initialSelection, onSelect, onClose, onSaved }: { album: Album; rule?: Rule; initialSelection?: string | null; onSelect?: (id: string | null, media?: Media) => void; onClose: () => void; onSaved: () => Promise<void> }) {
  const [items, setItems] = useState<Media[]>([]); const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(initialSelection === undefined ? album.manualCoverMediaId : initialSelection); const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [startOffset,setStartOffset]=useState(0); const [busy, setBusy] = useState(false); const version = useRef(0); const pending = useRef(false);
  const dialogRef=useModalEscape<HTMLElement>(onClose,busy);
  const [defaultCover,setDefaultCover]=useState<Media|null>(null);const [chosenImage,setChosenImage]=useState<Media|null>(album.cover ?? null);
  const shownCover=selected ? chosenImage : defaultCover;
  useEffect(()=>{let valid=true;void window.lumina.command({type:'albums.defaultCover',id:album.id,rule}).then((item)=>{if(valid)setDefaultCover(item);}).catch(()=>{});return()=>{valid=false;};},[album.id,rule]);
  async function load(reset: boolean, quiet=false,reveal?:AlbumReveal) {
    if (pending.current && !reset) return; const request = reset ? ++version.current : version.current; pending.current = true;
    try { const rows: Media[] = await window.lumina.command({ type: 'albums.candidates', id: album.id, query, rule, offset: reset ? 0 : items.length, limit: 100 }); if (request === version.current) { setItems((old) => reset ? rows : [...old, ...rows]); setMore(rows.length === 100); } } catch (reason) { setError(userErrorMessage(reason)); } finally { if (request === version.current) pending.current = false; }
  }
  useEffect(() => { void load(true); return () => { version.current++; }; }, [query]);
  return <div className="dialog-backdrop"><section ref={dialogRef} className="tag-dialog cover-picker" role="dialog" aria-modal="true" aria-label={t("设置封面")}><div className="dialog-head"><strong>{t("设置封面 ·")}{album.name}</strong><ActionButton className="icon-button" onClick={onClose}>×</ActionButton></div><div className="cover-picker-body"><aside><p>{t("当前封面")}</p>{shownCover && <img src={window.lumina.mediaUrl('thumbnail', shownCover.id)} alt={t("当前封面")} />}<ActionButton className="ghost" onClick={() => setSelected(null)}>{t("恢复默认封面")}</ActionButton><p className="dialog-hint">{selected ? t("已选择媒体") : t("自动 · 最新照片")}</p></aside><div><input className="organization-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("搜索照片名称或日期…")} /><p className="dialog-hint">{t("按拍摄时间 · 最新在前")}</p><CoverCandidateGrid items={items} selected={selected} onSelect={(id)=>{setSelected(id);setChosenImage(items.find((item)=>item.id===id) ?? null);}} onEnd={() => { if (more) void load(false); }} /></div></div>{error && <p className="form-error">{translateMessage(error)}</p>}<div className="dialog-footer library-dialog-actions"><ActionButton className="ghost" onClick={onClose}>{t("取消")}</ActionButton><ActionButton className="primary" disabled={busy} onClick={async () => { setBusy(true); try { if (onSelect) onSelect(selected,chosenImage ?? undefined); else { await window.lumina.command({ type: 'albums.setCover', id: album.id, mediaId: selected }); await onSaved(); } onClose(); } catch (reason) { setError(userErrorMessage(reason)); } finally { setBusy(false); } }}>{t("保存封面")}</ActionButton></div></section></div>;
}

function albumParentOptions(albums:Album[],exclude?:string){
  const forbidden=new Set<string>(exclude?[exclude]:[]);let changed=true;while(changed){changed=false;for(const album of albums)if(album.parentId&&forbidden.has(album.parentId)&&!forbidden.has(album.id)){forbidden.add(album.id);changed=true;}}
  return albums.filter(album=>album.kind!=='smart'&&!forbidden.has(album.id)).map(album=>{const names=[album.name],seen=new Set([album.id]);let parent=album.parentId;while(parent&&!seen.has(parent)){seen.add(parent);const row=albums.find(row=>row.id===parent);if(!row)break;names.unshift(row.name);parent=row.parentId;}return {id:album.id,label:names.join(' / ')};});
}
function AlbumFolderDialog({folder,albums,parentId:initialParentId,onClose,onSaved}:{folder:Album|'create';albums:Album[];parentId:string|null;onClose:()=>void;onSaved:()=>Promise<void>}){
 const existing=typeof folder==='object'?folder:null,[name,setName]=useState(existing?.name??''),[parentId,setParentId]=useState(existing?(existing.parentId??null):initialParentId),[busy,setBusy]=useState(false),[error,setError]=useState('');const ref=useModalEscape<HTMLFormElement>(onClose,busy);
 return <div className="dialog-backdrop"><ActionForm ref={ref} className="tag-dialog library-form" role="dialog" aria-modal="true" aria-label={existing?t("编辑文件夹"):t("新建文件夹")} onSubmit={async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');try{await window.lumina.command({type:'albums.folder',id:existing?.id,name,parentId});await onSaved();onClose();}catch(error){setError(userErrorMessage(error));}finally{setBusy(false);}}}>
 <div className="dialog-head"><strong>{existing?t("编辑文件夹"):t("新建文件夹")}</strong><ActionButton type="button" className="icon-button" disabled={busy} aria-label={t("关闭")} onClick={onClose}>×</ActionButton></div><div className="library-fields"><label>{t("文件夹名称")}<input autoFocus aria-label={t("文件夹名称")} value={name} maxLength={200} onChange={event=>setName(event.target.value)}/></label><label>{t("所在位置")}<select aria-label={t("文件夹所在位置")} value={parentId??''} onChange={event=>setParentId(event.target.value||null)}><option value="">{t("相册首页")}</option>{albumParentOptions(albums,existing?.id).map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</select></label><p className="dialog-hint">{t("用于组织相册，最多 5 级；不会创建或移动磁盘文件。")}</p>{error&&<p className="form-error" role="alert">{translateMessage(error)}</p>}</div><div className="dialog-footer library-dialog-actions"><ActionButton type="button" className="ghost" disabled={busy} onClick={onClose}>{t("取消")}</ActionButton><ActionButton type="submit" className="primary" disabled={busy||!name.trim()}>{busy?t("保存中…"):t("保存")}</ActionButton></div></ActionForm></div>;
}
