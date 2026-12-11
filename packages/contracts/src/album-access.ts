export type AlbumAccessMode='all'|'selected';
export type AlbumPermissionRule={albumId:string;view:boolean|number;export:boolean|number;navigationOnly?:boolean};
export type AlbumPermissionNode={id:string;parentId?:string|null};
export function selectedAlbumPermission(albums:AlbumPermissionNode[],rules:AlbumPermissionRule[],id:string){
 const byId=new Map(albums.map(row=>[row.id,row])),byRule=new Map(rules.map(row=>[row.albumId,row])),seen=new Set<string>();let current:string|null|undefined=id;
 while(current&&!seen.has(current)){seen.add(current);const rule=byRule.get(current);if(rule)return {view:!rule.navigationOnly&&Boolean(rule.view),export:!rule.navigationOnly&&Boolean(rule.view)&&Boolean(rule.export),inherited:current!==id};current=byId.get(current)?.parentId;}
 return {view:false,export:false,inherited:false};
}
export function selectedAlbumScope(albums:AlbumPermissionNode[],rules:AlbumPermissionRule[]){
 const byId=new Map(albums.map(row=>[row.id,row])),byRule=new Map(rules.map(row=>[row.albumId,row])),memo=new Map<string,{view:boolean;export:boolean}>(),visiting=new Set<string>();
 function effective(id:string):{view:boolean;export:boolean}{const cached=memo.get(id);if(cached)return cached;if(visiting.has(id))return {view:false,export:false};visiting.add(id);const rule=byRule.get(id),parent=byId.get(id)?.parentId;const value=rule?{view:!rule.navigationOnly&&Boolean(rule.view),export:!rule.navigationOnly&&Boolean(rule.view)&&Boolean(rule.export)}:parent&&byId.has(parent)?effective(parent):{view:false,export:false};visiting.delete(id);memo.set(id,value);return value;}
 const allowed=new Set<string>(),exportable=new Set<string>(),catalog=new Set<string>();for(const album of albums){const rule=effective(album.id);if(rule.view){allowed.add(album.id);catalog.add(album.id);}if(rule.export)exportable.add(album.id);}
 for(const id of allowed){const seen=new Set([id]);let parent=byId.get(id)?.parentId;while(parent&&byId.has(parent)&&!seen.has(parent)){seen.add(parent);catalog.add(parent);parent=byId.get(parent)?.parentId;}}
 return {allowed,exportable,catalog,navigation:new Set([...catalog].filter(id=>!allowed.has(id)))};
}
