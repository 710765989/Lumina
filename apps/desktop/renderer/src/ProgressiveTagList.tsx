import {forwardRef,useCallback,useImperativeHandle,useLayoutEffect,useRef,useState,type ForwardedRef,type HTMLAttributes,type ReactElement,type ReactNode,type RefAttributes,type RefObject} from 'react';
import {tagListBatchSize,tagListWindow} from './tag-list-window';

export function useTagListWindow(node:RefObject<HTMLDivElement>,total:number,resetKey:string,activeIndex=-1){
 const lastKey=useRef(resetKey);
 const [window,setWindow]=useState({key:resetKey,count:tagListBatchSize});
 const count=tagListWindow(total,window.key===resetKey?window.count:tagListBatchSize,activeIndex);
 const grow=useCallback((element:HTMLDivElement)=>{
  if(element.clientHeight>0&&count<total&&element.scrollHeight-element.scrollTop-element.clientHeight<=64)setWindow({key:resetKey,count:Math.min(total,count+tagListBatchSize)});
 },[count,total,resetKey]);
 useLayoutEffect(()=>{const element=node.current;if(!element)return;if(lastKey.current!==resetKey){element.scrollTop=0;lastKey.current=resetKey;setWindow({key:resetKey,count:tagListBatchSize});}const scroll=()=>grow(element);element.addEventListener('scroll',scroll);grow(element);return()=>element.removeEventListener('scroll',scroll);},[node,grow,resetKey]);
 return count;
}
type Props<T>=Omit<HTMLAttributes<HTMLDivElement>,'children'> & {items:readonly T[];renderItem:(item:T,index:number)=>ReactNode;resetKey:string;activeIndex?:number;leading?:ReactNode};
function ProgressiveTagListInner<T>({items,renderItem,resetKey,activeIndex=-1,leading,...attributes}:Props<T>,ref:ForwardedRef<HTMLDivElement>){
 const node=useRef<HTMLDivElement>(null),count=useTagListWindow(node,items.length,resetKey,activeIndex);
 useImperativeHandle(ref,()=>node.current!,[]);
 return <div {...attributes} ref={node}>{leading}{items.slice(0,count).map(renderItem)}</div>;
}
// Each dropdown/flyout owns its window. Extending a list never queries the
// backend or changes the complete candidate set used by keyboard navigation.
export const ProgressiveTagList=forwardRef(ProgressiveTagListInner) as <T>(props:Props<T>&RefAttributes<HTMLDivElement>)=>ReactElement;
