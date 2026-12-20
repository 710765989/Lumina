import sharp,{type Sharp} from 'sharp';
import {Worker} from 'node:worker_threads';
import path from 'node:path';
import {stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {ffmpegBinary} from './ffmpeg-binary.js';
import {imageColorInfo,toneMapPreview,type ColorInfo} from './hdr.js';

export const advancedPhoto=/\.(?:heic|heif|raw|cr2|cr3|nef|nrw|arw|dng|orf|rw2|pef|raf|srw)$/iu;
// Avoid retained source handles and large libvips buffers after previews close.
sharp.cache(false);
const flights=new Map<string,Promise<Buffer>>();
let active=0;const waiters:(()=>void)[]=[];
async function slot(){if(!active){active=1;return;}await new Promise<void>(resolve=>waiters.push(resolve));}
function release(){const next=waiters.shift();if(next)next();else active=0;}
export type PhotoOptions={maxSize?:number;signal?:AbortSignal};
async function decode(file:string,options:PhotoOptions){
 const info=await stat(file);if(info.size>512*1024**2)throw Error('照片超过512MB解码上限，请使用专业软件查看');
 const key=JSON.stringify([file,info.size,info.mtimeMs,info.ctimeMs,options.maxSize??0]),pending=flights.get(key);if(pending)return pending;
 const work=(async()=>{await slot();try{options.signal?.throwIfAborted();return await new Promise<Buffer>((resolve,reject)=>{
  const workerFile=process.env.LUMINA_IMAGE_WORKER??path.join(path.dirname(process.argv[1]??'').replace(/app\.asar(?=[\\/]|$)/u,'app.asar.unpacked'),'advanced-image-worker.cjs');
  const worker=new Worker(workerFile,{workerData:{file,maxSize:options.maxSize??0,decoderRoot:process.env.LUMINA_IMAGE_DECODER_ROOT},resourceLimits:{maxOldGenerationSizeMb:384}});
  let settled=false;const finish=(error?:Error,bytes?:Buffer)=>{if(settled)return;settled=true;clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);void worker.terminate();if(error)reject(error);else resolve(bytes!);},cancel=()=>finish(Error('照片解码已取消')),timer=setTimeout(()=>finish(Error('照片解码超时，请使用其他软件查看')),60000);
  options.signal?.addEventListener('abort',cancel,{once:true});if(options.signal?.aborted)cancel();
  worker.once('message',value=>value.error?finish(Error('此照片暂时无法解码，请使用其他软件查看')):finish(undefined,Buffer.from(value.bytes)));
  worker.once('error',()=>finish(Error('照片解码组件不可用，请检查安装文件')));worker.once('exit',()=>{if(!settled)finish(Error('照片解码未完成，请重试'));});
 });}finally{release();}})();flights.set(key,work);try{return await work;}finally{if(flights.get(key)===work)flights.delete(key);}
}
// The bundled sharp can inspect some 10/12-bit AVIF files but cannot
// decode their pixels. Keep the HDR transfer intact up to the float filter.
async function avifPreview(file:string,options:PhotoOptions,color:ColorInfo,metadata:sharp.Metadata){
 const width=metadata.width??0,height=metadata.height??0;
 if(!width||!height||width*height>80_000_000||(await stat(file)).size>512*1024**2)throw Error('照片超过解码上限');
 const size=options.maxSize??Math.max(width,height);
 const filters:string[]=[];
 if(Math.max(width,height)>size)filters.push('scale='+size+':'+size+':force_original_aspect_ratio=decrease');
 if(color.hdr){
  const primary=color.colorPrimaries==='bt2020'?'bt2020':'bt709';
  const transfer=color.colorTransfer==='arib-std-b67'?'arib-std-b67':'smpte2084';
  filters.push('format=yuv444p16le','zscale=pin='+primary+':tin='+transfer+':min='+(primary==='bt2020'?'bt2020nc':'bt709')+':t=linear:npl=203',
   'format=gbrpf32le','zscale=p=bt709','tonemap=tonemap=hable:desat=1','zscale=t=iec61966-2-1:m=gbr:r=full');
 }
 filters.push('format=rgb24');
 await slot();
 try{
  options.signal?.throwIfAborted();
  return await new Promise<Buffer>((resolve,reject)=>{
   const child=spawn(ffmpegBinary(),['-nostdin','-v','error','-threads','2','-max_pixels','80000000','-protocol_whitelist','file','-i',file,
    '-map','0:v:0','-an','-sn','-dn','-frames:v','1','-filter_threads','1','-vf',filters.join(','),
    '-threads','2','-f','image2pipe','-c:v','png','-compression_level','1','pipe:1'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
   const chunks:Buffer[]=[];let length=0,cancelled=false;
   const abort=()=>{cancelled=true;child.kill();};
   const timer=setTimeout(abort,60000);
   const clear=()=>{clearTimeout(timer);options.signal?.removeEventListener('abort',abort);};
   options.signal?.addEventListener('abort',abort,{once:true});
   child.stdout.on('data',(chunk:Buffer)=>{
    length+=chunk.length;
    if(length>Math.min(size*size,width*height)*4+1024*1024){abort();return;}
    chunks.push(chunk);
   });
   child.once('error',()=>{clear();reject(Error('照片解码组件不可用，请检查安装文件'));});
   child.once('close',code=>{
    clear();
    if(options.signal?.aborted)reject(Error('照片解码已取消'));
    else if(cancelled||code!==0||!length)reject(Error('此照片暂时无法解码，请使用其他软件查看'));
    else resolve(Buffer.concat(chunks,length));
   });
  });
 }finally{release();}
}
/** Native formats stay on the fast path. Dedicated decoders are lazy workers. */
export async function photoPipeline(file:string,options:PhotoOptions={}):Promise<Sharp>{
 options.signal?.throwIfAborted();let pipeline:Sharp;
 if(advancedPhoto.test(file))pipeline=sharp(await decode(file,options),{failOn:'error',limitInputPixels:80_000_000});
 else pipeline=sharp(file,{failOn:'error',limitInputPixels:80_000_000});
 const color=await imageColorInfo(file);
 if(/\.avif$/iu.test(file)){
  const metadata=await pipeline.metadata();
  if(color.hdr||metadata.depth==='ushort'){
   const data=await avifPreview(file,options,color,metadata);
   return sharp(data,{limitInputPixels:80_000_000});
  }
 }
 if(color.hdr){if(options.maxSize)pipeline=pipeline.resize({width:options.maxSize,height:options.maxSize,fit:'inside',withoutEnlargement:true});const pixels=await pipeline.ensureAlpha().raw().toBuffer({resolveWithObject:true});await toneMapPreview(pixels.data,color,options.signal);pipeline=sharp(pixels.data,{raw:{width:pixels.info.width,height:pixels.info.height,channels:4}});}
 return pipeline;
}
