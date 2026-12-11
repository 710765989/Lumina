import {selectedAlbumPermission,type AlbumAccessMode,type AlbumPermissionRule} from '@lumina/contracts';
import {isVisibleAlbum} from './album-search';
import type {Album} from './media-types';
export function albumAccessOptions(albums:Album[],query='',includeUnavailable=false){
 const byId=new Map(albums.map(album=>[album.id,album])),children=new Map<string|null,Album[]>(),seen=new Set<string>(),result:Array<{album:Album;path:string;depth:number;available:boolean}>=[];
 for(const album of albums){const parent=album.parentId&&byId.has(album.parentId)?album.parentId:null;children.set(parent,[...(children.get(parent)??[]),album]);}
 function visit(album:Album,path:string[],availableParent:boolean){if(seen.has(album.id))return;seen.add(album.id);const trail=[...path,album.name],available=availableParent&&isVisibleAlbum(album);if(includeUnavailable||available)result.push({album,path:trail.join(' / '),depth:path.length,available});for(const child of children.get(album.id)??[])visit(child,trail,available);}
 for(const album of children.get(null)??[])visit(album,[],true);
 for(const album of albums)if(!seen.has(album.id))visit(album,[],true);
 const term=query.trim().toLocaleLowerCase();return result.filter(row=>!term||`${row.path}\n${row.album.description}`.toLocaleLowerCase().includes(term));
}
export type AlbumAccessRule=AlbumPermissionRule;
// A branch switch updates its descendants. Granting a child also opens the
// ancestor route, while leaving the other branches' explicit rules intact.
export function setAlbumAccessBranch(albums:Album[],rules:AlbumAccessRule[],id:string,field:'view'|'export',allowed:boolean,mode:AlbumAccessMode='all'):AlbumAccessRule[]{
 const byId=new Map(albums.map(album=>[album.id,album])),byRule=new Map(rules.map(rule=>[rule.albumId,{...rule}])),branch=new Set([id]);
 let changed=true;while(changed){changed=false;for(const album of albums)if(album.parentId&&branch.has(album.parentId)&&!branch.has(album.id)){branch.add(album.id);changed=true;}}
 function set(target:string){const inherited=effectiveAlbumRule(albums,rules,target,mode),rule=byRule.get(target)??{albumId:target,view:inherited.view,export:inherited.export};delete rule.navigationOnly;rule[field]=allowed;if(field==='view'&&!allowed)rule.export=false;if(field==='export'&&allowed)rule.view=true;byRule.set(target,rule);}
 for(const target of branch)set(target);
 if(allowed||mode==='selected'){const seen=new Set([id]);let parent=byId.get(id)?.parentId;while(parent&&!seen.has(parent)){seen.add(parent);const rule=byRule.get(parent)??{albumId:parent,view:true,export:true};rule.view=true;if(mode==='selected'){rule.navigationOnly=true;rule.export=false;}else if(field==='export')rule.export=true;byRule.set(parent,rule);parent=byId.get(parent)?.parentId;}}
 return [...byRule.values()];
}
export function visibleAlbumAccessRows(albums:Album[],query:string,collapsed:ReadonlySet<string>){
 const all=albumAccessOptions(albums),byId=new Map(albums.map(album=>[album.id,album])),term=query.trim().toLocaleLowerCase(),matches=new Set(albumAccessOptions(albums,query).map(row=>row.album.id));
 if(term)for(const id of [...matches]){const seen=new Set([id]);let parent=byId.get(id)?.parentId;while(parent&&!seen.has(parent)){seen.add(parent);matches.add(parent);parent=byId.get(parent)?.parentId;}}
 return all.filter(row=>{if(term)return matches.has(row.album.id);const seen=new Set([row.album.id]);let parent=row.album.parentId;while(parent&&!seen.has(parent)){if(collapsed.has(parent))return false;seen.add(parent);parent=byId.get(parent)?.parentId;}return true;});
}
export function setAllAlbumAccess(albums:Album[],rules:AlbumAccessRule[],allowed:boolean):AlbumAccessRule[]{
 const ids=new Set(albums.map(album=>album.id));
 return [...rules.filter(rule=>!ids.has(rule.albumId)),...albums.map(album=>({albumId:album.id,view:allowed,export:allowed}))];
}
export function effectiveAlbumRule(albums:Album[],rules:AlbumAccessRule[],id:string,mode:AlbumAccessMode='all'){
 if(mode==='selected')return selectedAlbumPermission(albums,rules,id);
 const byId=new Map(albums.map(album=>[album.id,album])),byRule=new Map(rules.map(rule=>[rule.albumId,rule])),seen=new Set<string>();let current:string|null|undefined=id,view=true,delivery=true,inherited=false;
 while(current&&!seen.has(current)){seen.add(current);const rule=byRule.get(current);if(rule){if(current!==id&&(!rule.view||!rule.export))inherited=true;view=view&&Boolean(rule.view);delivery=delivery&&Boolean(rule.view)&&Boolean(rule.export);}current=byId.get(current)?.parentId;}
 return {view,export:delivery,inherited};
}
