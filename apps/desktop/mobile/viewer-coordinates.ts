/** Convert physical screen coordinates to the rotated viewing surface. */
export function viewerPoint(x:number,y:number,rect:{left:number;top:number;width:number;height:number},width:number,height:number,rotated:boolean){
 const dx=x-rect.left-rect.width/2,dy=y-rect.top-rect.height/2;
 return rotated?{x:width/2+dy,y:height/2-dx}:{x:width/2+dx,y:height/2+dy};
}
