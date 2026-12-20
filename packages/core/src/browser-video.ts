import {createHash,randomUUID} from 'node:crypto';
import {mkdir,stat,statfs,rename,unlink} from 'node:fs/promises';
import path from 'node:path';
import {rawMedia,updateMetadata,type LuminaDatabase} from '@lumina/storage';
import {runFfmpeg,probeVideoMetadata} from './thumbnail.js';
import {registerMediaCache} from './media-cache-cleanup.js';
import {rememberCache} from './cache-inventory.js';

export const remuxVersion='browser-mp4-v1';
const key=(id:string,fingerprint:string,version:string)=>'playback-'+createHash('sha256').update(id+':'+fingerprint+':'+version).digest('hex')+'.mp4';

// Keep a seekable file so mobile browsers can use their usual byte ranges.
// The video stream is copied without decoding. Only incompatible audio needs
// encoding. A cancelled/slow attempt never publishes a partial MP4.
export class BrowserVideo{
 private active?:string;
 constructor(private db:LuminaDatabase,private directory:()=>string|undefined){}
 busy(name:string){return this.active===name;}
 async prepare(id:string,signal:AbortSignal){
  signal.throwIfAborted();
  const root=this.directory(),media=rawMedia(this.db,id);
  if(!root||!media||media.kind!=='video')throw Error('视频不可用');
  const name=key(id,media.fingerprint,remuxVersion),target=path.join(root,name);
  const current=()=>this.db.open&&this.directory()===root&&rawMedia(this.db,id)?.fingerprint===media.fingerprint;
  for(const cachePath of [path.join(root,key(id,media.fingerprint,media.metadata.hdr?'h264-sdr-v2':'h264-v1')),target]){
   const info=await stat(cachePath).catch(()=>null);
   if(info?.isFile()&&info.size>0&&current())return {cachePath};
  }
  if(!current()||this.active||media.sizeBytes>1024**3)throw Error('暂不可快速封装');
  const abort=new AbortController(),temp=target+'.'+randomUUID()+'.tmp.mp4';
  signal.throwIfAborted();
  this.active=name;
  const cancel=()=>abort.abort();
  signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(()=>abort.abort(),8000);
  try{
   let metadata=media.metadata;
   if(!metadata.videoCodec||typeof metadata.audioCodec!=='string'){
    const info=await probeVideoMetadata(media.absolutePath,abort.signal);
    if(!current())throw Error('视频已变化');
    updateMetadata(this.db,id,{videoCodec:info.videoCodec,audioCodec:info.audioCodec});
    metadata=info;
   }
   if(!['h264','hevc','av1','vp9'].includes(String(metadata.videoCodec)))throw Error('当前编码需要转换');
   await mkdir(root,{recursive:true});
   const disk=await statfs(root);
   if(disk.bavail*disk.bsize<media.sizeBytes*1.1+128*1024**2||!current())throw Error('缓存空间不足或文件已变化');
   const copyAudio=!metadata.audioCodec||metadata.audioCodec==='aac';
   const tag=metadata.videoCodec==='hevc'?['-tag:v','hvc1']:[];
   await runFfmpeg(['-nostdin','-v','error','-y','-protocol_whitelist','file','-i',media.absolutePath,
    '-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-c:v','copy',...tag,
    '-c:a',copyAudio?'copy':'aac',...copyAudio?[]:['-threads:a','1','-ac','2','-b:a','160k'],
    '-movflags','+faststart',temp],abort.signal);
   if(!(await stat(temp)).size||!current())throw Error('视频已变化');
   abort.signal.throwIfAborted();
   await rename(temp,target);
   if(!current()){await unlink(target).catch(()=>{});throw Error('视频已变化');}
   registerMediaCache(this.db,id,target);
   await rememberCache(this.db,root,target);
   return {cachePath:target};
  }finally{
   clearTimeout(timer);signal.removeEventListener('abort',cancel);
   await unlink(temp).catch(()=>{});
   this.active=undefined;
  }
 }
}
