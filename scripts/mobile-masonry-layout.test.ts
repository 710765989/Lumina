import {it,expect} from 'vitest';
import {masonryLayout} from '../apps/desktop/mobile/masonry-layout';
const items=Array.from({length:93},(_,index)=>({width:[100,240,90,170][index%4]!,height:[210,80,170,110,90][index%5]!}));
it.each([[358,3,5],[958,5,8]])('preserves sorted reading order for mixed portrait/landscape media at width %s',(width,columns,gap)=>{
 const {positions,height}=masonryLayout(items,width,columns,gap);
 const reading=positions.map((position,index)=>({...position,index})).sort((a,b)=>Math.abs(a.top-b.top)<.001?a.left-b.left:a.top-b.top);
 expect(reading.map(item=>item.index)).toEqual(items.map((_,index)=>index));
 for(const [index,position] of positions.entries()){
  expect(position.left).toBeGreaterThanOrEqual(0);expect(position.left+position.width).toBeLessThanOrEqual(width+.001);
  expect(position.top+position.height).toBeLessThanOrEqual(height+.001);expect(position.height/position.width).toBeCloseTo(items[index]!.height/items[index]!.width);
  for(const other of positions.slice(index+1))expect(position.left+position.width<=other.left+.001||other.left+other.width<=position.left+.001||position.top+position.height<=other.top+.001||other.top+other.height<=position.top+.001).toBe(true);
 }
});
it('keeps earlier positions when a later page is appended and handles missing dimensions',()=>{
 const first=masonryLayout(items.slice(0,60),358,3,5),next=masonryLayout(items,358,3,5);
 expect(next.positions.slice(0,60)).toEqual(first.positions);
 const empty=masonryLayout([],358,3,5);expect(empty).toEqual({positions:[],height:0});
 expect(masonryLayout([{width:null,height:null}],358,3,5).positions[0]!.height/masonryLayout([{width:null,height:null}],358,3,5).positions[0]!.width).toBe(3/4);
});
