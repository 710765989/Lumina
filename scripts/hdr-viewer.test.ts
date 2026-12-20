import {it,expect} from 'vitest';
import {hdrPhotoSource,hdrLabel} from '../apps/desktop/renderer/src/hdr-preview';
const avif={kind:'photo',id:'1',absolutePath:'file.avif',hidden:false,sizeBytes:3000,modifiedAtMs:0,metadata:{width:900,height:700,hdr:true,colorTransfer:'smpte2084'}};
it('selects the original only with a reported HDR display or a manual request',()=>{
 expect(hdrPhotoSource(avif,true)).toBe(true);
 expect(hdrPhotoSource(avif,false)).toBe(false);
 expect(hdrPhotoSource(avif,false,'original')).toBe(true);
 expect(hdrPhotoSource(avif,true,'fallback')).toBe(false);
 expect(hdrPhotoSource(avif,true,'sdr')).toBe(false);
 expect(hdrPhotoSource({...avif,absolutePath:'photo.JPG',metadata:{...avif.metadata,gainMap:true}},true)).toBe(true);
 expect(hdrLabel(avif.metadata)).toBe('HDR · PQ');
 expect(hdrLabel({...avif.metadata,colorTransfer:'arib-std-b67'})).toBe('HDR · HLG');
});
it('keeps SDR, unsupported codecs, unknown transfer functions, oversized files and animation on their existing paths',()=>{
 for(const item of [
  {...avif,metadata:{...avif.metadata,hdr:false}}, {...avif,absolutePath:'photo.heic'},
  {...avif,metadata:{...avif.metadata,colorTransfer:'bt709'}},{...avif,metadata:{...avif.metadata,width:200000}},
  {...avif,sizeBytes:600*1024**2},{...avif,metadata:{...avif.metadata,animated:true}}
 ])expect(hdrPhotoSource(item,true)).toBe(false);
});
