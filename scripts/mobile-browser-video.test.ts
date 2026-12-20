import {it,expect} from 'vitest';
import {tryBrowserMp4} from '../apps/desktop/mobile/browser-video';
const supported=(type:string)=>type.includes('avc1')?'probably':'';
it('only attempts remuxing when MP4 packaging can help the browser',()=>{
 for(const container of ['mkv','avi','mov']){
  expect(tryBrowserMp4({container,videoCodec:'h264',audioCodec:'aac'},supported)).toBe(true);
  expect(tryBrowserMp4({container,videoCodec:'mpeg4'},supported)).toBe(false);
 }
 expect(tryBrowserMp4({container:'mp4',videoCodec:'h264',audioCodec:'aac'},supported)).toBe(false);
 expect(tryBrowserMp4({container:'mp4',videoCodec:'h264',audioCodec:'ac3'},supported)).toBe(true);
 expect(tryBrowserMp4({container:'mp4',videoCodec:'hevc'},supported)).toBe(false);
 expect(tryBrowserMp4({container:'mp4',videoCodec:'hevc'},()=> 'maybe')).toBe(true);
 expect(tryBrowserMp4({container:'mkv',sizeBytes:1024**3+1},supported)).toBe(false);
});
