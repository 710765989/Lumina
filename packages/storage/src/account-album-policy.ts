import type {AlbumAccessMode,AlbumPermissionRule} from '@lumina/contracts';
import type {LuminaDatabase} from './index.js';
export function accountAlbumPolicy(db:LuminaDatabase,id:string){
 const stored=db.prepare('SELECT value_json AS value FROM main.settings WHERE key=?').get('security-album-access:'+id) as {value:string}|undefined;
 let value:{mode?:AlbumAccessMode;navigationIds?:string[]}={};try{value=stored?JSON.parse(stored.value):{};}catch{}
 const rules=db.prepare('SELECT album_id AS albumId,can_view AS view,can_export AS export FROM main.account_album_acl WHERE account_id=?').all(id) as AlbumPermissionRule[];
 const mode:AlbumAccessMode=value.mode==='all'||value.mode==='selected'?value.mode:rules.some(rule=>Boolean(rule.view))?'selected':'all';
 const navigation=new Set(value.navigationIds??[]);
 if(!stored&&mode==='selected'){
  // Old partial parent checkboxes opened a route without distinguishing it
  // from a grant. Keep these ancestors as navigation, never as broad grants.
  const albums=db.prepare('SELECT id,parent_id AS parentId FROM main.albums').all() as {id:string;parentId:string|null}[],byId=new Map(albums.map(row=>[row.id,row]));
  for(const rule of rules.filter(row=>!row.view)){const seen=new Set([rule.albumId]);let parent=byId.get(rule.albumId)?.parentId;while(parent&&!seen.has(parent)){seen.add(parent);navigation.add(parent);parent=byId.get(parent)?.parentId;}}
 }
 return {mode,rules:rules.map(rule=>({...rule,view:Boolean(rule.view),export:Boolean(rule.export),...navigation.has(rule.albumId)?{navigationOnly:true}:{}}))};
}
export function saveAccountAlbumPolicy(db:LuminaDatabase,id:string,mode:AlbumAccessMode,rules:AlbumPermissionRule[]){
 db.prepare('INSERT INTO settings(key,value_json) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run('security-album-access:'+id,JSON.stringify({mode,navigationIds:mode==='selected'?rules.filter(rule=>rule.navigationOnly).map(rule=>rule.albumId):[]}));
}
