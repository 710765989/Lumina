import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ActionButton} from './ActionControls';
import {VaultFilmstrip,type VaultPreviewItem} from './VaultFilmstrip';
import {t} from './i18n';
import {releaseMediaResource} from './release-media';
import {userErrorMessage} from './user-error';
import {useModalEscape} from './useModalEscape';

export function VaultPreview({item,expanded=false,onExpand,onChange,onClose}:{item:VaultPreviewItem;expanded?:boolean;onExpand:()=>void;onChange:(item:VaultPreviewItem)=>void;onClose:()=>void}){
 const panel=useModalEscape<HTMLDivElement>(()=>{if(document.fullscreenElement===panel.current)void document.exitFullscreen().catch(()=>{});else onClose();});
 const image=useRef<HTMLImageElement>(null),video=useRef<HTMLVideoElement>(null),timer=useRef<ReturnType<typeof setTimeout>>(),pending=useRef(false),moving=useRef(false);
 const [full,setFull]=useState(false),[controls,setControls]=useState(false),[error,setError]=useState(''),[ids,setIds]=useState<string[]>([item.id]);
 const current=useRef({item,ids,onChange});current.current={item,ids,onChange};
 async function fullscreen(){const node=panel.current;if(!node||pending.current)return;pending.current=true;try{if(document.fullscreenElement===node)await document.exitFullscreen();else await node?.requestFullscreen();if(node.isConnected)node.focus({preventScroll:true});}catch(reason){if(node.isConnected)setError(userErrorMessage(reason));}finally{pending.current=false;}}
 async function goTo(target:number,step=1){if(moving.current)return;moving.current=true;const snapshot=current.current.ids;try{for(let at=target;at>=0&&at<snapshot.length;at+=step){const rows:VaultPreviewItem[]=await window.lumina.command({type:'vault.playbackItems',ids:[snapshot[at]!]});if(!panel.current)return;if(rows[0]){current.current.onChange(rows[0]);return;}}}catch(reason){if(panel.current)setError(userErrorMessage(reason));}finally{moving.current=false;}}
 useEffect(()=>{
  let valid=true,running=false,dirty=false,scheduled:ReturnType<typeof setTimeout>|undefined;
  const load=async()=>{if(!valid)return;if(running){dirty=true;return;}running=true;try{const next:string[]=await window.lumina.command({type:'vault.playlist'});if(valid)setIds(previous=>previous.length===next.length&&previous.every((id,at)=>id===next[at])?previous:next);}catch(reason){if(valid)setError(userErrorMessage(reason));}finally{running=false;if(valid&&dirty){dirty=false;schedule();}}};
  const schedule=()=>{if(!valid||scheduled)return;scheduled=setTimeout(()=>{scheduled=undefined;void load();},200);};
  void load();const stop=window.lumina.onLibraryChanged(schedule),changed=window.lumina.onVaultChanged(change=>{if(change.itemIds.length)setIds(previous=>previous.filter(id=>!change.itemIds.includes(id)));schedule();});
  return()=>{valid=false;clearTimeout(scheduled);stop();changed();};
 },[]);
 useEffect(()=>{setError('');const resource=video.current??image.current;return()=>{if(resource)releaseMediaResource(resource);};},[item.id]);
 useEffect(()=>{
  const node=panel.current,previousFocus=document.activeElement;if(expanded)node?.focus({preventScroll:true});
  const changed=()=>{setFull(document.fullscreenElement===node);setControls(false);clearTimeout(timer.current);};
  const keys=(event:KeyboardEvent)=>{
   if(event.isComposing||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
   if(document.fullscreenElement&&document.fullscreenElement!==node)return;if(!document.fullscreenElement&&Array.from(document.querySelectorAll('[role=dialog]')).at(-1)!==node)return;
   if(event.key==='Enter'){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat){void window.lumina.command({type:'vault.touch'}).catch(()=>{});void fullscreen();}}
   else if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();event.stopImmediatePropagation();const step=event.key==='ArrowLeft'?-1:1;void window.lumina.command({type:'vault.touch'}).catch(()=>{});void goTo(current.current.ids.indexOf(current.current.item.id)+step,step);}
  };
  document.addEventListener('fullscreenchange',changed);window.addEventListener('keydown',keys,true);
  return()=>{clearTimeout(timer.current);document.removeEventListener('fullscreenchange',changed);window.removeEventListener('keydown',keys,true);if(document.fullscreenElement===node)void document.exitFullscreen().catch(()=>{});if(expanded&&previousFocus instanceof HTMLElement&&previousFocus.isConnected)previousFocus.focus({preventScroll:true});};
 },[]);
 function reveal(event:React.MouseEvent){if(!full)return;clearTimeout(timer.current);const rect=event.currentTarget.getBoundingClientRect();if(event.clientY-rect.top<88||rect.bottom-event.clientY<180)setControls(true);else timer.current=setTimeout(()=>setControls(false),600);}
 const failed=()=>setError(t('此格式暂不能在保险库中预览，请移出后使用其他播放器。')),index=ids.indexOf(item.id),source=`lumina-media://vault/${item.id}?kind=original`;
 const view=<div ref={panel} className={`vault-preview${expanded?' vault-preview-window':''}${controls?' show-controls':''}`} data-kind={item.kind} tabIndex={-1} role="dialog" aria-modal={expanded?'true':undefined} aria-label={item.name} onMouseMove={reveal} onMouseLeave={()=>{if(full)setControls(false);}}>
  <div className="vault-preview-tools"><strong title={item.name}>{item.name}</strong><span>{index>=0?index+1:'–'} / {ids.length}</span>{!expanded&&<ActionButton className="ghost" onClick={onExpand}>{t('打开')}</ActionButton>}<ActionButton className="ghost" title={t('回车切换全屏')} onClick={fullscreen}>{full?t('退出全屏'):t('全屏')}</ActionButton><ActionButton className="ghost" onClick={onClose}>{t('关闭预览')}</ActionButton></div>
  <div className="vault-preview-stage">{item.kind==='video'?<video key={item.id} ref={video} src={source} controls autoPlay onError={failed}/>:<img key={item.id} ref={image} src={source} alt={item.name} onError={failed}/>}</div>
  <ActionButton className="vault-preview-prev" aria-label={t('上一项')} disabled={index<=0} onClick={()=>goTo(index-1,-1)}>‹</ActionButton><ActionButton className="vault-preview-next" aria-label={t('下一项')} disabled={index<0||index>=ids.length-1} onClick={()=>goTo(index+1)}>›</ActionButton>
  <VaultFilmstrip ids={ids} item={item} onSelect={at=>void goTo(at)}/>
  {error&&<p className="vault-preview-error" role="alert">{error}</p>}
 </div>;
 return expanded?createPortal(view,document.body):view;
}
