import {it,expect,beforeEach,afterEach} from 'vitest';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {openDatabase,updateMetadata} from '@lumina/storage';
import {LibraryService} from './service.js';
import {imageColorInfo,gainMapMarker,toneMapPreview,toneMapPixels} from './hdr.js';
import {runFfmpeg} from './thumbnail.js';
import {photoPipeline} from './photo-decoder.js';
import {extractMetadata} from './geography.js';
let root:string;
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-hdr-'));});
afterEach(async()=>{await rm(root,{recursive:true,force:true,maxRetries:4});});
const xmp='<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/" hdrgm:Version="1.0" xmlns:Item="http://ns.google.com/photos/1.0/container/item/" Item:Semantic="GainMap"/></rdf:RDF></x:xmpmeta>';
it('recognizes gain map markers on scan and on first open of older JPEG records without touching originals',async()=>{
 expect(gainMapMarker(Buffer.from('GainMap HDR'))).toBe(false);
 expect(gainMapMarker(Buffer.from(xmp.replace('GainMap','Primary')))).toBe(false);
 const file=path.join(root,'photo.jpg');
 const jpeg=await sharp({create:{width:100,height:60,channels:3,background:'#3578ab'}}).jpeg().toBuffer();
 const data=Buffer.from('http://ns.adobe.com/xap/1.0/\0'+xmp);
 const marker=Buffer.from([255,225,0,0]);marker.writeUInt16BE(data.length+2,2);
 await writeFile(file,Buffer.concat([jpeg.subarray(0,2),marker,data,jpeg.subarray(2)]));
 const bytes=await readFile(file);
 expect(await extractMetadata(file)).toMatchObject({gainMap:true,hdr:true});
 const db=openDatabase(path.join(root,'test.db')),service=new LibraryService(db,path.join(root,'cache'),{maintenanceOnly:true});
 try{
  await service.handle({type:'roots.addAndScan',absolutePath:root});
  const [item]=await service.handle({type:'media.list'}) as any[];
  updateMetadata(db,item.id,{animationVersion:3,hdr:false,gainMap:null});
  expect(await service.handle({type:'media.animation',id:item.id})).toMatchObject({gainMap:true,hdr:true,animated:false});
  expect(await service.handle({type:'media.details',id:item.id})).toMatchObject({metadata:{gainMap:true,hdr:true}});
  expect(await readFile(file)).toEqual(bytes);
 }finally{service.close();db.close();}
});
it.each(['smpte2084','arib-std-b67','bt709'])('decodes real 10-bit %s AVIF as full-size and odd-sized SDR previews',async transfer=>{
 const file=path.join(root,'sample.avif'),hdr=transfer!=='bt709';
 await runFfmpeg(['-y','-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=480x320:rate=1','-frames:v','1','-vf','format=yuv420p10le','-c:v','libaom-av1','-still-picture','1','-cpu-used','8','-threads','2','-color_primaries',hdr?'bt2020':'bt709','-color_trc',transfer,'-colorspace',hdr?'bt2020nc':'bt709',file]);
 const original=await readFile(file);
 expect((await imageColorInfo(file)).hdr).toBe(hdr);
 for(const maxSize of [100,undefined]){
  const preview=await (await photoPipeline(file,{maxSize})).png().toBuffer();
  expect(await sharp(preview).metadata()).toMatchObject({width:maxSize??480,height:maxSize?67:320});
  expect((await sharp(preview).stats()).channels[0]!.max).toBeGreaterThan(50);
 }
 expect(await readFile(file)).toEqual(original);
});
it('preserves alpha, leaves SDR intact and honors cancellation between mapping blocks',async()=>{
 const rgba=Uint8Array.from([180,140,240,105]);
 expect(toneMapPixels(rgba.slice(),4,{hdr:false})).toEqual(rgba);
 const info={hdr:true,colorTransfer:'smpte2084',colorPrimaries:'bt2020'};
 const p=rgba.slice();await toneMapPreview(p,info);
 expect(p[3]).toBe(105);expect(p[1]).not.toBe(140);
 const stop=new AbortController(),pixels=new Uint8Array(4*65537).fill(100);
 const task=toneMapPreview(pixels,info,stop.signal);stop.abort();
 await expect(task).rejects.toThrow();expect(pixels[pixels.length-2]).toBe(100);
});
