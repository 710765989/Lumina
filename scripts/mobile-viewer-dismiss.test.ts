import {describe,expect,it} from 'vitest';
import {dismissDistance,dismissGesture,dismissProgress,horizontalSwipe} from '../apps/desktop/mobile/viewer-dismiss';

describe('mobile viewer dismiss gestures',()=>{
 it('recognizes a downward gesture in portrait mode',()=>{
  expect(dismissGesture(12,90,false)).toBe(true);
  expect(dismissDistance(12,90,false)).toBe(90);
 });
 it('uses the rotated viewing axis in landscape mode',()=>{
  expect(dismissGesture(90,12,true)).toBe(true);
  expect(dismissDistance(90,12,true)).toBe(90);
 });
 it('keeps horizontal photo navigation separate from dismissing',()=>{
  expect(dismissGesture(90,12,false)).toBe(false);
  expect(horizontalSwipe(90,12,false)).toBe(90);
  expect(horizontalSwipe(12,-90,true)).toBe(90);
 });
 it('clamps the iOS-style pull progress to the viewport',()=>{
  expect(dismissProgress(-10,800)).toBe(0);
  expect(dismissProgress(220,800)).toBeCloseTo(.5);
  expect(dismissProgress(800,800)).toBe(1);
 });
});
