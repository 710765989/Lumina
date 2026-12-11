export type TagSummary={name:string;englishName?:string;count:number;key:string;path:string;legacy?:boolean;pathIds?:string[];inherited?:boolean;coveredByDescendants?:boolean;descendantPaths?:string[]};

// Large selections arrive in batches. A parent must remain visible when even
// one batch contains media with only that parent, without a longer child path.
export function mergeTagSummaries(batches:readonly (readonly TagSummary[])[]):TagSummary[]{
 const result=new Map<string,TagSummary>();
 for(const batch of batches)for(const row of batch){
  const previous=result.get(row.key);
  result.set(row.key,previous?{...row,count:previous.count+row.count,inherited:Boolean(previous.inherited&&row.inherited),coveredByDescendants:Boolean(previous.coveredByDescendants&&row.coveredByDescendants),descendantPaths:[...new Set([...(previous.descendantPaths??[]),...(row.descendantPaths??[])])]}:{...row});
 }
 return [...result.values()].sort((a,b)=>a.path.localeCompare(b.path));
}
