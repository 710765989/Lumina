import {useEffect,useState,type ReactNode} from 'react';
import {ActionButton} from './ActionControls';
import {t} from './i18n';

const storageKey='lumina.sidebar.collapsed';
export function useSidebar(){
 const [preferred,setPreferred]=useState(()=>{try{return localStorage.getItem(storageKey)==='1';}catch{return false;}});
 const [compact,setCompact]=useState(()=>matchMedia('(max-width: 999px)').matches);
 const [drawer,setDrawer]=useState(false);
 useEffect(()=>{
  const query=matchMedia('(max-width: 999px)');
  const update=()=>{setCompact(query.matches);setDrawer(false);};
  query.addEventListener('change',update);
  return()=>query.removeEventListener('change',update);
 },[]);
 useEffect(()=>{
  if(!drawer)return;
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setDrawer(false);document.querySelector<HTMLButtonElement>('.sidebar-toggle')?.focus();}};
  window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);
 },[drawer]);
 function toggle(){
  if(compact){setDrawer(open=>!open);return;}
  const next=!preferred;
  setPreferred(next);
  try{localStorage.setItem(storageKey,next?'1':'0');}catch{/* Storage may be unavailable. */}
 }
 return {collapsed:compact?!drawer:preferred,toggle,drawer,close:()=>setDrawer(false)};
}

const icons={
 library:<>
  <rect x="2.5" y="3.5" width="19" height="17" rx="3"/>
  <circle cx="15.8" cy="8.8" r="1.7"/>
  <path d="m3 17 5.1-5.2a1.4 1.4 0 0 1 2 0l4.7 4.7 2.6-2.5a1.4 1.4 0 0 1 2 0l2.1 2.1"/>
 </>,
 albums:<>
  <path d="M7 2.5h10M4.8 5.5h14.4"/>
  <rect x="2.5" y="8.5" width="19" height="13" rx="2.5"/>
  <path d="m3 18 4.4-4.1a1.3 1.3 0 0 1 1.8 0l3.1 3 2.6-2.2 6.2 5"/>
  <circle cx="16.8" cy="12.2" r=".7" fill="currentColor" stroke="none"/>
 </>,
 tags:<>
  <path d="M3 5a2 2 0 0 1 2-2h6.5a2.5 2.5 0 0 1 1.8.75l7.6 7.65a2.2 2.2 0 0 1 0 3.1l-6.4 6.4a2.2 2.2 0 0 1-3.1 0l-7.65-7.6A2.5 2.5 0 0 1 3 11.5Z"/>
  <circle cx="8" cy="8" r="1.6"/>
 </>,
 geo:<>
  <path d="M19.1 9.3c0 5.1-7.1 12.1-7.1 12.1s-7.1-7-7.1-12.1a7.1 7.1 0 1 1 14.2 0Z"/>
  <circle cx="12" cy="9.3" r="2.65"/>
 </>,
 trash:<>
  <path d="M3 6h18M8.5 6V4A1.5 1.5 0 0 1 10 2.5h4A1.5 1.5 0 0 1 15.5 4v2M5 6l1 13.3a2.2 2.2 0 0 0 2.2 2.1h7.6a2.2 2.2 0 0 0 2.2-2.1L19 6M10 10v7M14 10v7"/>
 </>,
 duplicates:<>
  <path d="M14 3H5a2 2 0 0 0-2 2v9M11 18H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v2"/>
  <circle cx="16.2" cy="16.2" r="4.2"/><path d="m19.3 19.3 2.5 2.5"/>
 </>,
 general:<>
  <path d="M10.3 2h3.4l.6 2.4 1.6.7 2.2-1.3 2.1 2.1-1.3 2.2.7 1.6 2.4.6v3.4l-2.4.6-.7 1.6 1.3 2.2-2.1 2.1-2.2-1.3-1.6.7-.6 2.4h-3.4l-.6-2.4-1.6-.7-2.2 1.3-2.1-2.1 1.3-2.2-.7-1.6-2.4-.6v-3.4l2.4-.6.7-1.6-1.3-2.2 2.1-2.1 2.2 1.3 1.6-.7Z"/>
  <circle cx="12" cy="12" r="3.4"/>
 </>,
 theme:<>
  <path d="M12 2.6a9.4 9.4 0 1 0 0 18.8c1.7 0 2.5-1.25 1.8-2.7l-.4-.9c-.7-1.6.3-3 2-3h2c2.7 0 4-1.6 4-4C21.4 6.4 17 2.6 12 2.6Z"/>
  <g stroke="none" fill="currentColor"><circle cx="6.8" cy="12.6" r="1.35"/><circle cx="8.8" cy="8.1" r="1.35"/><circle cx="13.4" cy="6.9" r="1.35"/><circle cx="17.2" cy="10" r="1.35"/></g>
 </>,
 account:<>
  <circle cx="9.5" cy="7.6" r="4"/>
  <path d="M2.5 20.3v-1.6a4.4 4.4 0 0 1 4.4-4.4h5.2a4.4 4.4 0 0 1 4.4 4.4v1.6M16 4a3.8 3.8 0 0 1 0 7.2m2 3.4a4.4 4.4 0 0 1 3.5 4.3v1.4"/>
 </>,
 about:<><circle cx="12" cy="12" r="9.25"/><path d="M10.7 11.3h1.5V17m-1.7 0H14"/><circle cx="12" cy="7.45" r="1.2" stroke="none" fill="currentColor"/></>,
 storage:<><path d="M2.5 14 5.2 5.9a2 2 0 0 1 1.9-1.4h9.8a2 2 0 0 1 1.9 1.4l2.7 8.1"/><rect x="2.5" y="12.5" width="19" height="7" rx="2.5"/><path d="M6 16h.1M9.5 16h.1"/></>,
};
function Icon({children}:{children:ReactNode}){
 return <svg className="sidebar-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>;
}
export function SidebarToggle({collapsed,toggle}:ReturnType<typeof useSidebar>){
 const label=collapsed?t('展开侧边栏'):t('收起侧边栏');
 return <ActionButton type="button" className="sidebar-toggle" aria-controls="main-sidebar" aria-expanded={!collapsed} aria-label={label} title={label} onClick={toggle}>
  <Icon><rect x="2.5" y="3.5" width="19" height="17" rx="3"/><path d="M9 4v16"/><path d={collapsed?'m14 9 3 3-3 3':'m17 9-3 3 3 3'}/></Icon>
 </ActionButton>;
}

type Page='library'|'albums'|'tags'|'geo'|'trash'|'duplicates';
type Setting='general'|'theme'|'account'|'about';
type Props={
 collapsed:boolean;active:Page|'settings'|'hidden';section:Setting;
 navigate:(page:Page)=>void;settings:(section:Setting)=>void;
 summary:string;detail:string;
};
export function Sidebar({collapsed,active,section,navigate,settings,summary,detail}:Props){
 const [tip,setTip]=useState<{label:string;x:number;y:number}>();
 useEffect(()=>{setTip(undefined);},[collapsed,active,section]);
 function hint(label:string){
  const show=(element:HTMLElement)=>{
   if(!collapsed)return;
   const rect=element.getBoundingClientRect();
   setTip({label,x:rect.right+16,y:Math.max(52,Math.min(innerHeight-52,rect.top+rect.height/2))});
  };
  return {
   onPointerEnter:(event:React.PointerEvent<HTMLElement>)=>show(event.currentTarget),
   onPointerLeave:()=>setTip(undefined),
   onFocus:(event:React.FocusEvent<HTMLElement>)=>{if(event.currentTarget.matches(':focus-visible'))show(event.currentTarget);},
   onBlur:()=>setTip(undefined)
  };
 }
 function entry(id:Page|Setting,label:string,action:()=>void){
  const selected=active==='settings'?section===id:active===id;
  return <ActionButton type="button" data-page={id} permission={['trash','duplicates','general','theme'].includes(id)?'admin':undefined} className={'nav-item'+(selected?' active':'')} aria-label={label} aria-current={selected?'page':undefined}
   {...hint(label)} onClick={()=>{setTip(undefined);action();}}>
   <Icon>{icons[id]}</Icon><span className="sidebar-label">{label}</span>
  </ActionButton>;
 }
 const storage=[t('图库存储'),summary,detail].join('\n');
 return <aside id="main-sidebar" className={'sidebar'+(collapsed?' is-collapsed':'')} onKeyDown={event=>{if(event.key==='Escape')setTip(undefined);}}>
  <nav aria-label={t('主导航')} onScroll={()=>setTip(undefined)}>
   {entry('library',t('图库'),()=>navigate('library'))}
   {entry('albums',t('相册'),()=>navigate('albums'))}
   {entry('tags',t('标签'),()=>navigate('tags'))}
   {entry('geo',t('足迹'),()=>navigate('geo'))}
   {entry('trash',t('回收站'),()=>navigate('trash'))}
   {entry('duplicates',t('重复检测'),()=>navigate('duplicates'))}
   <div className="sidebar-divider"><span>{t('设置')}</span></div>
   {entry('general',t('常规'),()=>settings('general'))}
   {entry('theme',t('主题'),()=>settings('theme'))}
   {entry('account',t('账号管理'),()=>settings('account'))}
   {entry('about',t('关于'),()=>settings('about'))}
  </nav>
  <div className="sidebar-bottom">
   {collapsed?<div className="sidebar-storage-icon" role="img" tabIndex={0} aria-label={storage} {...hint(storage)}><Icon>{icons.storage}</Icon></div>:
    <div className="storage-card"><strong>{t('图库存储')}</strong><span>{summary}</span><span>{detail}</span></div>}
  </div>
  {collapsed&&tip&&<div role="tooltip" className="sidebar-tip" style={{left:tip.x,top:tip.y}}>{tip.label}</div>}
 </aside>;
}
