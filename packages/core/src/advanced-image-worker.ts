import {parentPort,workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
const require=createRequire(__filename);
const maxPixels=80_000_000;
function dimensions(width:number,height:number){if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>maxPixels)throw Error('照片尺寸超出解码上限');}
async function main(){
 const root=workerData.decoderRoot??path.join(__dirname,'image-decoders'),file=workerData.file as string,bytes=await readFile(file);let pipeline:sharp.Sharp;
 if(/\.(?:heic|heif)$/iu.test(file)){
  const factory=require(path.join(root,'heif/libheif.cjs')),module=factory({wasmBinary:await readFile(path.join(root,'heif/libheif.wasm')),print:()=>{},printErr:()=>{}}),decoder=new module.HeifDecoder(),images=decoder.decode(bytes);
  if(!images.length)throw Error('HEIF中没有可解码图像');
  const image=images.find((value:any)=>value.is_primary?.())??images[0];const width=image.get_width(),height=image.get_height();dimensions(width,height);
  const pixels=await new Promise<Uint8Array>((resolve,reject)=>image.display({data:new Uint8ClampedArray(width*height*4),width,height},(value:any)=>value?resolve(value.data):reject(Error('HEIF解码失败'))));
  pipeline=sharp(pixels,{raw:{width,height,channels:4}});
 }else{
  const factory=(await import(pathToFileURL(path.join(root,'raw/libraw.mjs')).href)).default,module=await factory({wasmBinary:await readFile(path.join(root,'raw/libraw.wasm')),print:()=>{},printErr:()=>{}}),raw=new module.LibRaw();
  try{
   raw.open(new Uint8Array(bytes),{useCameraWb:true,outputColor:1,outputBps:8,halfSize:Boolean(workerData.maxSize&&workerData.maxSize<=4096),userQual:0});
   const meta=raw.metadata();dimensions(meta.raw_width||meta.width,meta.raw_height||meta.height);
   let thumbnail:any;if(workerData.maxSize)try{thumbnail=raw.thumbnailData();}catch{}
   if(thumbnail?.format==='jpeg'&&Math.max(thumbnail.width,thumbnail.height)>=Math.min(workerData.maxSize,1600))pipeline=sharp(Buffer.from(thumbnail.data)).rotate();
   else{const output=raw.imageData();dimensions(output.width,output.height);if(output.bits!==8||![3,4].includes(output.colors))throw Error('RAW像素格式不支持');pipeline=sharp(Buffer.from(output.data),{raw:{width:output.width,height:output.height,channels:output.colors}});}
  }finally{raw.delete();}
 }
 if(workerData.maxSize)pipeline=pipeline.resize({width:workerData.maxSize,height:workerData.maxSize,fit:'inside',withoutEnlargement:true});
 const output=await pipeline.toColourspace('srgb').withIccProfile('srgb').png().toBuffer();parentPort!.postMessage({bytes:output},[output.buffer as ArrayBuffer]);
}
void main().catch(()=>parentPort!.postMessage({error:true}));
