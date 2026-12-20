export type BrowserSource={sourceKey?:string;modifiedAtMs?:number;videoCodec?:string;audioCodec?:string;container?:string;sizeBytes?:number};
const videoTags:Record<string,string[]>={h264:['avc1.42E01E'],hevc:['hvc1.1.6.L93.B0','hvc1.2.4.L153.B0'],av1:['av01.0.05M.08'],vp9:['vp09.00.10.08']};

// canPlayType is only a hint. Always give the actual source the first try.
// After a failure, skip remuxing codecs the browser cannot decode in MP4.
export function tryBrowserMp4(source:BrowserSource,canPlay:(type:string)=>string){
 const {videoCodec,container,audioCodec,sizeBytes}=source;
 if(sizeBytes&&sizeBytes>1024**3)return false;
 if(!videoCodec)return ['mkv','avi','mov'].includes(container??'');
 const tags=videoTags[videoCodec];
 if(!tags?.some(tag=>canPlay('video/mp4; codecs="'+tag+'"')))return false;
 // Rewrapping the same AVC + AAC streams in MP4 cannot fix decoder errors.
 return !['mp4','m4v'].includes(container??'')||videoCodec==='hevc'||Boolean(audioCodec&&audioCodec!=='aac');
}
