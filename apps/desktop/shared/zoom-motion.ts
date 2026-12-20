export type Transform={scale:number;x:number;y:number};
export const fitTransform:Transform={scale:1,x:0,y:0};
export const cssTransform=({x,y,scale}:Transform)=>`translate(${x}px,${y}px) scale(${scale})`;

// An equal change in magnification should feel similar at 1× and 10×.
// Interpolate translation by the same scale fraction to keep the tap fixed.
export function zoomFrames(from:Transform,to:Transform){
 return Array.from({length:25},(_,i)=>{
  if(i===0)return from;
  if(i===24)return to;
  const t=i/24,ease=t*t*(3-2*t);
  const scale=from.scale*Math.pow(to.scale/from.scale,ease);
  const progress=from.scale===to.scale?ease:(scale-from.scale)/(to.scale-from.scale);
  return {scale,x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress};
 });
}
