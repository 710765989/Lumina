import sharp from 'sharp';
import {type Watermark,watermarkSchema} from '@lumina/contracts';
import {unlink,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {probeVideoMetadata,runFfmpeg} from './thumbnail.js';
import {videoSdrFilter} from './hdr.js';
import {photoPipeline} from './photo-decoder.js';

const escape=(text:string)=>text.replace(/[&<>"']/gu,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]!));
export async function watermarkLabel(width:number,height:number,input:Watermark){
 const value=watermarkSchema.parse(input),margin=Math.max(3,Math.round(Math.min(width,height)*.025));
 const fontSize=Math.max(10,Math.round(Math.min(width,height)*value.scale));
 const label=await sharp({text:{text:`<span foreground="white">${escape(value.text)}</span>`,font:`sans ${fontSize}`,rgba:true,width:Math.max(1,width-margin*2),align:'center'}}).trim().resize({width:Math.max(1,width-margin*2),height:Math.max(1,height-margin*2),fit:'inside',withoutEnlargement:true}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(let index=3;index<label.data.length;index+=4)label.data[index]=Math.round(label.data[index]!*value.opacity);
 const left=value.position==='center'?Math.round((width-label.info.width)/2):value.position.endsWith('left')?margin:width-label.info.width-margin;
 const top=value.position==='center'?Math.round((height-label.info.height)/2):value.position.startsWith('top')?margin:height-label.info.height-margin;
 const png=await sharp(label.data,{raw:{width:label.info.width,height:label.info.height,channels:4}}).png().toBuffer();
 return {png,left:Math.max(0,left),top:Math.max(0,top)};
}
export async function watermarkedPhoto(source:string,target:string,watermark:Watermark,maxSize?:number,signal?:AbortSignal,png=false){
 maxSize??=4096;signal?.throwIfAborted();const image=await photoPipeline(source,{maxSize,signal});
 let pipeline=image.rotate();if(maxSize)pipeline=pipeline.resize({width:maxSize,height:maxSize,fit:'inside',withoutEnlargement:true});
 const base=await pipeline.toColourspace('srgb').withIccProfile('srgb').png().toBuffer({resolveWithObject:true});
 signal?.throwIfAborted();const label=await watermarkLabel(base.info.width,base.info.height,watermark);
 const result=sharp(base.data).composite([{input:label.png,left:label.left,top:label.top}]).withIccProfile('srgb');await (png?result.png():result.jpeg({quality:92})).toFile(target);signal?.throwIfAborted();
}
export async function watermarkedVideo(source:string,target:string,watermark:Watermark,signal?:AbortSignal){
 const meta=await probeVideoMetadata(source),ratio=Math.min(1,1920/Math.max(meta.width,meta.height)),width=Math.max(2,Math.floor(meta.width*ratio/2)*2),height=Math.max(2,Math.floor(meta.height*ratio/2)*2);
 const label=await watermarkLabel(width,height,watermark),stamp=path.join(path.dirname(target),`.lumina-watermark-${randomUUID()}.png`);
 try{
  await writeFile(stamp,label.png,{flag:'wx'});
  const filter=[videoSdrFilter(meta),`scale=${width}:${height}`].filter(Boolean).join(',');
  await runFfmpeg(['-y','-hide_banner','-loglevel','error','-threads','2','-i',source,'-i',stamp,'-filter_complex_threads','1','-filter_complex',`[0:v:0]${filter}[base];[base][1:v:0]overlay=${label.left}:${label.top}:format=auto,format=yuv420p[out]`,'-map','[out]','-map','0:a?','-c:v','libx264','-threads','2','-preset','veryfast','-crf','21','-c:a','aac','-map_metadata','-1','-map_chapters','-1','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart','-f','mp4',target],signal);
 }finally{await unlink(stamp).catch(()=>{});}
}
