import {expect,it} from 'vitest';
import {fitTransform,zoomFrames} from '../apps/desktop/shared/zoom-motion';

it.each([1.1,2,8,24])('keeps a tapped image point fixed through both directions at %sx',scale=>{
 const point={x:-63,y:31};
 const end={scale,x:point.x*(1-scale),y:point.y*(1-scale)};
 const frames=zoomFrames(fitTransform,end),back=zoomFrames(end,fitTransform);
 expect(frames[0]).toEqual(fitTransform);
 expect(frames.at(-1)).toEqual(end);
 expect(back.at(-1)).toEqual(fitTransform);
 for(const [i,frame] of frames.entries()){
  expect(frame.x+frame.scale*point.x).toBeCloseTo(point.x);
  expect(frame.y+frame.scale*point.y).toBeCloseTo(point.y);
  expect(frame.scale).toBeCloseTo(back[back.length-i-1]!.scale);
  if(i)expect(frame.scale).toBeGreaterThan(frames[i-1]!.scale);
 }
});
it('reverses from the visible frame and handles equal-scale motion',()=>{
 const partial=zoomFrames(fitTransform,{scale:10,x:300,y:-160})[9]!;
 const reversed=zoomFrames(partial,fitTransform);
 expect(reversed[0]).toEqual(partial);
 expect(reversed.at(-1)).toEqual(fitTransform);
 expect(zoomFrames(partial,{...partial,x:0}).every(t=>Number.isFinite(t.x))).toBe(true);
});
