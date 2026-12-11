// Coalesce concurrent reads without losing an invalidation that arrives while
// a response is in flight. Only the most recently requested snapshot is shown.
export function metadataRefresh<T>(read:()=>Promise<T>,apply:(value:T)=>void,failed:(error:unknown)=>void){
 let requested=0,work:Promise<void>|null=null;
 return ()=>{
  requested++;
  if(!work)work=Promise.resolve().then(async()=>{
   let version:number;
   do{
    version=requested;
    try{const value=await read();if(version===requested)apply(value);}
    catch(error){if(version===requested)failed(error);}
   }while(version!==requested);
  }).finally(()=>{work=null;});
  return work;
 };
}
