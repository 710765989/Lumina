import type {Media} from './media-types';

export type HdrChoice='original'|'sdr'|'fallback';
export function hdrPhotoSource(item:Media,highRange:boolean,choice?:HdrChoice){
 if(item.kind!=='photo'||!item.metadata?.hdr||item.metadata.animated)return false;
 const supported=item.metadata.gainMap?/\.jpe?g$/iu.test(item.absolutePath):
  /\.avif$/iu.test(item.absolutePath)&&['smpte2084','arib-std-b67'].includes(item.metadata.colorTransfer);
 if(!supported)return false;
 // Never request an unbounded original on automatic display changes.
 const pixels=Number(item.metadata.width)*Number(item.metadata.height);
 if(!Number.isFinite(pixels)||pixels<=0||pixels>80_000_000||item.sizeBytes>512*1024**2)return false;
 return choice?choice==='original':highRange;
}

export function hdrLabel(info?:Record<string,unknown>){
 if(!info?.hdr)return '';
 if(info.gainMap)return 'HDR · Gain Map';
 if(info.colorTransfer==='smpte2084')return 'HDR · PQ';
 if(info.colorTransfer==='arib-std-b67')return 'HDR · HLG';
 return 'HDR';
}
