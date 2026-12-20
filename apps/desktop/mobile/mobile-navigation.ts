export const mobilePages=['library','albums','tags','more'] as const;
export type Page=(typeof mobilePages)[number];
export type Scope={type:'album'|'tag';id:string;name:string;pathIds?:string[]};
export type TabLocation={scope:Scope|null;albumParent:string|null;query:string;kind:string;top:number};
export type AlbumRouteItem={id:string;name:string;parentId:string|null};
type Session={accountName:string;expiresAt:number;method?:'account'|'pair'};
type Navigation={session:string;page:Page;tabs:Partial<Record<Page,TabLocation>>;expanded:string[];showEmptyAlbums:boolean};
const key='lumina.mobile.navigation';

export const firstLocation=():TabLocation=>({scope:null,albumParent:null,query:'',kind:'',top:0});
export function parentAlbumLocation(current:TabLocation,albums:readonly AlbumRouteItem[],previous?:TabLocation):TabLocation|null{
 const albumId=current.scope?.type==='album'?current.scope.id:current.albumParent;
 const album=albumId?albums.find(row=>row.id===albumId):undefined;
 if(!album)return null;
 const parent=album.parentId?albums.find(row=>row.id===album.parentId):undefined;
 const target:TabLocation={...current,scope:current.scope?.type==='album'&&parent?{type:'album',id:parent.id,name:parent.name}:null,albumParent:current.scope?.type==='album'?null:parent?.id??null,top:0};
 return previous&&previous.scope?.type===target.scope?.type&&previous.scope?.id===target.scope?.id&&previous.albumParent===target.albumParent?previous:target;
}
export function parentTagLocation(previousPage:Page|undefined,previousLocation:TabLocation|undefined){
 return previousPage==='tags'&&previousLocation?previousLocation:firstLocation();
}
export function rootHistoryDistance(remainingEntries:number){
 return Math.max(1,remainingEntries+1);
}
function sessionKey(session:Session){
 return JSON.stringify([session.method??'pair',session.expiresAt,session.accountName]);
}
export function readNavigation(session:Session):Navigation|null{
 try{
  const value=JSON.parse(sessionStorage.getItem(key)??'null') as Navigation|null;
  if(value?.session!==sessionKey(session)||!mobilePages.includes(value.page)||!value.tabs)return null;
  return value;
 }catch{return null;}
}
export function saveNavigation(session:Session,page:Page,tabs:Navigation['tabs'],expanded:Set<string>,showEmptyAlbums:boolean){
 try{
  sessionStorage.setItem(key,JSON.stringify({session:sessionKey(session),page,tabs,expanded:[...expanded],showEmptyAlbums}));
 }catch{}
}
export function clearNavigation(){
 try{sessionStorage.removeItem(key);}catch{}
}

