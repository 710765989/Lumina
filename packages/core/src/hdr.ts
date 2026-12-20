import {open} from 'node:fs/promises';
export type ColorInfo={hdr:boolean;colorTransfer?:string;colorPrimaries?:string;colorMatrix?:string};
export function videoColorInfo(stream:string):ColorInfo{
 const colorTransfer=/smpte2084/iu.test(stream)?'smpte2084':/arib-std-b67/iu.test(stream)?'arib-std-b67':undefined;
 return {hdr:Boolean(colorTransfer),colorTransfer,colorPrimaries:/bt2020/iu.test(stream)?'bt2020':undefined,colorMatrix:/bt2020nc/iu.test(stream)?'bt2020nc':undefined};
}
/** Explicit HDR only: ordinary 10-bit SDR video must not be tone mapped. */
export function videoSdrFilter(info:Partial<ColorInfo>){
 if(!info.hdr||!['smpte2084','arib-std-b67'].includes(info.colorTransfer??''))return '';
 const transfer=info.colorTransfer==='arib-std-b67'?'arib-std-b67':'smpte2084';
 return `zscale=pin=${info.colorPrimaries??'bt2020'}:tin=${transfer}:min=${info.colorMatrix??'bt2020nc'}:t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=1,zscale=t=bt709:m=bt709:r=tv,format=yuv420p`;
}
// Reuse the XMP already read by sharp. Only the combination of a versioned
// HDR namespace and an explicit gain-map entry qualifies, never a filename.
export function gainMapMarker(xmp?:Buffer){
 if(!xmp?.length||xmp.length>1024*1024)return false;
 const xml=xmp.toString('utf8');
 return /xmlns:[\w-]+\s*=\s*["']http:\/\/ns\.adobe\.com\/hdr-gain-map\/1\.0\/["']/u.test(xml)
  && /:Version\s*=\s*["']1\.0["']/u.test(xml)
  && /:Semantic\s*=\s*["']GainMap["']/u.test(xml);
}
/** Read only bounded container color metadata, never decode on scan. */
export async function imageColorInfo(file:string):Promise<ColorInfo>{
 if(!/\.(?:avif|heic|heif)$/iu.test(file))return {hdr:false};
 const handle=await open(file,'r');try{const info=await handle.stat(),head=Buffer.alloc(Math.min(info.size,2*1024*1024));await handle.read(head,0,head.length,0);let at=head.indexOf('nclx');
  while(at>=0){if(at>=4&&head.toString('ascii',at-4,at)==='colr'&&at+10<=head.length){const primaries=head.readUInt16BE(at+4),transfer=head.readUInt16BE(at+6);if(transfer===16||transfer===18)return {hdr:true,colorTransfer:transfer===16?'smpte2084':'arib-std-b67',colorPrimaries:primaries===9?'bt2020':'bt709'};}at=head.indexOf('nclx',at+4);}return {hdr:false};
 }finally{await handle.close();}
}
// A lookup for each possible encoded byte avoids three expensive inverse
// transfer operations per pixel. The final quantization remains unchanged.
function transferTable(pq:boolean){
 return Float64Array.from({length:256},(_,index)=>{
  const value=index/255;
  if(!pq)return (value<=.5?value*value/3:(Math.exp((value-.55991073)/.17883277)+.28466892)/12)*1000/203;
  const p=value**(1/(2523/32));
  return (Math.max(p-3424/4096,0)/(2413/128-2392/128*p))**(1/(2610/16384))*10000/203;
 });
}
const pqTable=transferTable(true),hlgTable=transferTable(false);
const gamma=(value:number)=>value<=0?0:value>=1?255:Math.round(255*(value<=.0031308?value*12.92:1.055*value**(1/2.4)-.055));
export function toneMapPixels(data:Uint8Array,channels:number,info:ColorInfo){
 if(!info.hdr||!['smpte2084','arib-std-b67'].includes(info.colorTransfer??'')||![3,4].includes(channels))return data;
 const linear=info.colorTransfer==='smpte2084'?pqTable:hlgTable,wide=info.colorPrimaries==='bt2020';
 for(let i=0;i+2<data.length;i+=channels){
  let r=linear[data[i]!]!,g=linear[data[i+1]!]!,b=linear[data[i+2]!]!;
  const scale=1/(1+(.2627*r+.678*g+.0593*b));r*=scale;g*=scale;b*=scale;
  data[i]=gamma(wide?1.6605*r-.5876*g-.0728*b:r);
  data[i+1]=gamma(wide?-.1246*r+1.1329*g-.0083*b:g);
  data[i+2]=gamma(wide?-.0182*r-.1006*g+1.1187*b:b);
 }
 return data;
}
export async function toneMapPreview(data:Uint8Array,info:ColorInfo,signal?:AbortSignal){
 const block=4*65536;
 for(let start=0;start<data.length;start+=block){
  if(start)await new Promise<void>(resolve=>setImmediate(resolve));
  signal?.throwIfAborted();
  toneMapPixels(data.subarray(start,start+block),4,info);
 }
}
