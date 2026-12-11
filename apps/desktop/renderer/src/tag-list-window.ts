export const tagListBatchSize=40;
export function tagListWindow(total:number,requested:number,activeIndex=-1){return Math.min(total,Math.max(tagListBatchSize,requested,Math.ceil((activeIndex+1)/tagListBatchSize)*tagListBatchSize));}
