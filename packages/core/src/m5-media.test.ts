import {it,expect,beforeEach,afterEach} from 'vitest';
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import sharp from 'sharp';
import {watermarkSchema} from '@lumina/contracts';
import {watermarkLabel,watermarkedPhoto,watermarkedVideo} from './watermark.js';
import {photoPipeline} from './photo-decoder.js';
import {imageColorInfo,videoColorInfo,videoSdrFilter,toneMapPixels} from './hdr.js';
import {runFfmpeg,probeVideoMetadata} from './thumbnail.js';
let root:string;
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-m5-'));});
afterEach(async()=>{await rm(root,{recursive:true,force:true,maxRetries:5});});
const mark=watermarkSchema.parse({text:'Lumina <测试>&',position:'bottom-right',opacity:.7});
it('validates watermark inputs and keeps all positions inside the image',async()=>{
 for(const position of ['bottom-right','bottom-left','top-right','top-left','center'] as const){const value=await watermarkLabel(640,480,{...mark,position}),meta=await sharp(value.png).metadata();expect(value.left).toBeGreaterThanOrEqual(0);expect(value.top).toBeGreaterThanOrEqual(0);expect(value.left+meta.width!).toBeLessThanOrEqual(640);expect(value.top+meta.height!).toBeLessThanOrEqual(480);}
 for(const options of [{text:''},{text:'a'.repeat(81)},{text:'x',opacity:0},{text:'x',position:'invalid'},{text:'x',scale:100}])expect(watermarkSchema.safeParse(options).success).toBe(false);
});
it('burns the watermark into a new photo, changes the chosen area and leaves the original bytes intact',async()=>{
 const source=path.join(root,'source.jpg'),target=path.join(root,'copy.jpg');await sharp({create:{width:640,height:480,channels:3,background:'#204060'}}).jpeg().toFile(source);const before=await readFile(source);
 await watermarkedPhoto(source,target,mark);expect(await readFile(source)).toEqual(before);const {data,info}=await sharp(target).raw().toBuffer({resolveWithObject:true});expect(info.width).toBe(640);expect((await sharp(target).metadata()).icc?.length).toBeGreaterThan(0);
 let marked=0,opposite=0;for(let y=0;y<480;y++)for(let x=0;x<640;x++){const at=(y*640+x)*3;if(data[at]!>60){if(x>320&&y>240)marked++;if(x<100&&y<100)opposite++;}}expect(marked).toBeGreaterThan(20);expect(opposite).toBe(0);
});
it('distinguishes PQ/HLG from ten-bit SDR and maps encoded HDR pixels to bounded SDR values',()=>{
 expect(videoColorInfo('Video: hevc, yuv420p10le(bt2020nc/bt2020/smpte2084)')).toMatchObject({hdr:true,colorTransfer:'smpte2084'});
 expect(videoColorInfo('Video: hevc, yuv420p10le(bt709)')).toMatchObject({hdr:false});expect(videoSdrFilter({hdr:false})).toBe('');
 const source=new Uint8Array([60,60,60,255,130,130,130,255,245,245,245,255]),mapped=toneMapPixels(source.slice(),4,{hdr:true,colorTransfer:'smpte2084',colorPrimaries:'bt2020'});expect(mapped[0]).toBeLessThan(mapped[4]!);expect(mapped[4]).toBeLessThan(mapped[8]!);expect(mapped[8]).toBeLessThan(255);expect(mapped[3]).toBe(255);
});
it('generates a real PQ video, tone-maps a watermarked MP4 and preserves the HDR original',async()=>{
 const source=path.join(root,'hdr.mp4'),target=path.join(root,'copy.mp4');
 await runFfmpeg(['-y','-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x120:rate=8','-t','1','-vf','format=yuv420p10le','-c:v','libx265','-threads','2','-x265-params','pools=1:frame-threads=1:log-level=error','-color_primaries','bt2020','-color_trc','smpte2084','-colorspace','bt2020nc',source]);
 const before=await readFile(source),metadata=await probeVideoMetadata(source);expect(metadata.hdr).toBe(true);await watermarkedVideo(source,target,mark);expect(await readFile(source)).toEqual(before);expect((await probeVideoMetadata(target)).hdr).toBe(false);expect((await stat(target)).size).toBeGreaterThan(100);
},30000);
it.runIf(Boolean(process.env.LUMINA_M5_SAMPLES))('decodes real HEIC, lossy DNG and Sony RAW through the isolated worker, with cache-size output',async()=>{
 for(const name of ['example.heic','lossy.dng','example-sony.ARW']){const file=path.join(process.env.LUMINA_M5_SAMPLES!,name),before=await stat(file),output=await (await photoPipeline(file,{maxSize:640})).png().toBuffer(),meta=await sharp(output).metadata();expect(Math.max(meta.width!,meta.height!)).toBeLessThanOrEqual(640);expect(meta.width).toBeGreaterThan(0);expect((await stat(file)).mtimeMs).toBe(before.mtimeMs);}
},30000);
it('reads only explicit HDR nclx metadata and rejects corrupt specialized images with a Chinese error',async()=>{
 const file=path.join(root,'color.avif'),bytes=Buffer.alloc(24);bytes.write('colrnclx',4);bytes.writeUInt16BE(9,12);bytes.writeUInt16BE(16,14);await writeFile(file,bytes);expect(await imageColorInfo(file)).toMatchObject({hdr:true,colorTransfer:'smpte2084'});
 const corrupt=path.join(root,'broken.heic');await writeFile(corrupt,Buffer.from('broken HEIF'));await expect(photoPipeline(corrupt,{maxSize:640})).rejects.toThrow(/[\u4e00-\u9fff]/u);
});
