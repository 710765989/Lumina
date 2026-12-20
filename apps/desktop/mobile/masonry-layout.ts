/** Place the next sorted item in the shortest column. Unlike CSS columns,
 * positions progress from top to bottom, then left to right, in input order. */
export function masonryLayout(items:readonly {width:number|null;height:number|null}[],width:number,columns:number,gap:number){
 const count=Math.max(1,Math.floor(columns)),cardWidth=Math.max(0,(width-gap*(count-1))/count),bottoms=Array<number>(count).fill(0);
 const positions=items.map(item=>{
  let column=0;for(let i=1;i<count;i++)if(bottoms[i]!<bottoms[column]!-.001)column=i;
  const ratio=item.width&&item.height&&item.width>0&&item.height>0?item.height/item.width:3/4,height=cardWidth*ratio;
  const position={left:column*(cardWidth+gap),top:bottoms[column]!,width:cardWidth,height};bottoms[column]=position.top+height+gap;return position;
 });
 return {positions,height:items.length?Math.max(...bottoms)-gap:0};
}
