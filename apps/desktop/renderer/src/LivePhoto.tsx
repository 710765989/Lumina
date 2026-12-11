import {useEffect,useRef,useState,useMemo,type CSSProperties} from 'react';
import {ActionButton} from './ActionControls';
import {identifyLivePhoto,setLivePhotos,useLivePhotos,observeLivePhoto,useLivePhotoRevision} from './live-photos';
import {t} from './i18n';
import {releaseMediaResource} from './release-media';
import {useMediaActivity} from './MediaActivity';

export function LivePhoto({id,stamp,viewer=false,onPlaybackChange,playbackStyle}:{id:string;stamp:string;viewer?:boolean;onPlaybackChange?:(ready:boolean)=>void;playbackStyle?:CSSProperties}){
 const enabled=useLivePhotos(),active=useMediaActivity(),root=useRef<HTMLDivElement>(null),video=useRef<HTMLVideoElement>(null);
 const [companion,setCompanion]=useState<string|undefined>(),[compatible,setCompatible]=useState(false);
 const [visible,setVisible]=useState(viewer),[playing,setPlaying]=useState(false),[live,setLive]=useState(false),[failed,setFailed]=useState(false),[ready,setReady]=useState(false);
 const revision=useLivePhotoRevision(),session=useMemo(()=>crypto.randomUUID(),[id,enabled,playing]);
 useEffect(()=>{setLive(false);setCompanion(undefined);setCompatible(false);setFailed(false);setReady(false);},[id,stamp,revision]);
 useEffect(()=>{const node=root.current;if(!node||!active){setVisible(false);setPlaying(false);return;}return observeLivePhoto(node,viewer,live&&enabled,(visible,playing)=>{setVisible(visible);setPlaying(playing);});},[id,stamp,active,viewer,live,enabled]);
 useEffect(()=>{if(!active||!visible)return;let valid=true;void identifyLivePhoto(id,stamp).then(value=>{if(valid){setLive(Boolean(value));setCompanion(value?.videoId);}}).catch(()=>{});return()=>{valid=false;};},[id,stamp,active,visible,revision]);
 useEffect(()=>{setReady(false);const node=video.current;return()=>{if(node)releaseMediaResource(node);};},[id,enabled,active,playing,compatible]);
 useEffect(()=>{if(!compatible||!companion)return;return()=>{void window.lumina.command({type:'media.pauseCompatibility',id:companion,session}).catch(()=>{});};},[compatible,companion,session,playing]);
 useEffect(()=>{onPlaybackChange?.(enabled&&active&&playing&&ready&&!failed);return()=>onPlaybackChange?.(false);},[enabled,active,playing,ready,failed,onPlaybackChange]);
 return <div ref={root} className={`live-photo${viewer?' live-photo-viewer':''}`} data-live={live?'true':'false'}>
  {live&&<><ActionButton type="button" className="live-photo-badge" aria-label={enabled?t('关闭实况'):t('开启实况')} onClick={event=>{event.stopPropagation();setFailed(false);setLivePhotos(!enabled);}}><svg className="live-photo-state-icon" width="10" height="10" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>{enabled&&<circle cx="8" cy="8" r="3.5" fill="currentColor"/>}</svg> {t('实况')}</ActionButton>{!viewer&&<ActionButton type="button" className="live-photo-filter" aria-label={enabled?t('关闭实况'):t('开启实况')} onClick={event=>{event.stopPropagation();setFailed(false);setLivePhotos(!enabled);}}>{enabled?t('关闭实况'):t('开启实况')}</ActionButton>}{enabled&&active&&playing&&!failed&&<video ref={video} className={ready?'ready':''} style={playbackStyle} src={compatible&&companion?window.lumina.mediaUrl('playback',companion)+'?session='+session:window.lumina.mediaUrl('live',id)} muted autoPlay loop playsInline preload="metadata" onLoadedData={event=>{setReady(true);void event.currentTarget.play().catch(()=>{});}} onError={event=>{setReady(false);if(!compatible&&companion&&[3,4].includes(event.currentTarget.error?.code??0))setCompatible(true);else setFailed(true);}}/>}{viewer&&failed&&<span className="live-photo-failed">{t('实况片段暂不能播放，已显示静态照片。')}</span>}</>}
 </div>;
}
