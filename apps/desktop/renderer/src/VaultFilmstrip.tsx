import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ActionButton} from './ActionControls';
import {t} from './i18n';

export type VaultPreviewItem={id:string;name:string;kind:string;sizeBytes?:number};
const STEP=70;
export function VaultFilmstrip({ids,item,onSelect}:{ids:string[];item:VaultPreviewItem;onSelect:(index:number)=>void}){
 const strip=useRef<HTMLDivElement>(null),cache=useRef(new Map<string,VaultPreviewItem>());
 const [position,setPosition]=useState({left:0,width:800}),[records,setRecords]=useState(new Map<string,VaultPreviewItem>()),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 const first=Math.max(0,Math.floor(position.left/STEP)-3),last=Math.min(ids.length,Math.ceil((position.left+position.width)/STEP)+3);
 useLayoutEffect(()=>{const node=strip.current;if(!node)return;const measure=()=>setPosition({left:node.scrollLeft,width:node.clientWidth}),observer=new ResizeObserver(measure);observer.observe(node);measure();const wheel=(event:WheelEvent)=>{if(event.ctrlKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;event.preventDefault();node.scrollLeft+=event.deltaY*(event.deltaMode===1?20:event.deltaMode===2?node.clientWidth:1);};node.addEventListener('wheel',wheel,{passive:false});return()=>{observer.disconnect();node.removeEventListener('wheel',wheel);};},[]);
 useLayoutEffect(()=>{const node=strip.current,at=ids.indexOf(item.id);if(!node||at<0)return;if(at*STEP<node.scrollLeft||(at+1)*STEP>node.scrollLeft+node.clientWidth)node.scrollLeft=Math.max(0,at*STEP-(node.clientWidth-STEP)/2);setPosition({left:node.scrollLeft,width:node.clientWidth});},[item.id,ids]);
 useEffect(()=>{
  let valid=true;const wanted=ids.slice(first,last),keep=new Set(wanted);setFailed(false);
  for(const id of cache.current.keys())if(!keep.has(id))cache.current.delete(id);if(keep.has(item.id))cache.current.set(item.id,item);setRecords(new Map(cache.current));
  const missing=wanted.filter(id=>!cache.current.has(id));
  void(async()=>{for(let at=0;at<missing.length;at+=31){const rows:VaultPreviewItem[]=await window.lumina.command({type:'vault.playbackItems',ids:missing.slice(at,at+31)});if(!valid)return;for(const row of rows)cache.current.set(row.id,row);setRecords(new Map(cache.current));}})().catch(()=>{if(valid)setFailed(true);});
  return()=>{valid=false;};
 },[ids,first,last,item,retry]);
 return <div ref={strip} className="vault-filmstrip" aria-label={t('胶片条')} onScroll={event=>setPosition({left:event.currentTarget.scrollLeft,width:event.currentTarget.clientWidth})}>
  <div className="vault-filmstrip-canvas" style={{width:ids.length*STEP,minWidth:'100%'}}>{ids.slice(first,last).map((id,offset)=>{const row=records.get(id);return <ActionButton key={id} type="button" data-vault-film-index={first+offset} aria-current={id===item.id?'true':undefined} aria-label={row?.name??t('第 {0} 项',[first+offset+1])} title={row?.name} className={id===item.id?'active':''} style={{left:(first+offset)*STEP}} onClick={()=>onSelect(first+offset)}>{row?<img src={`lumina-media://vault/${id}?kind=thumbnail`} alt="" loading="lazy" onError={event=>event.currentTarget.style.visibility='hidden'}/>:<span>·</span>}{row?.kind==='video'&&<span className="vault-film-video">▶</span>}</ActionButton>;})}</div>
  {failed&&<ActionButton className="vault-film-retry" onClick={()=>setRetry(value=>value+1)}>{t('胶片加载失败 · 重试')}</ActionButton>}
 </div>;
}
