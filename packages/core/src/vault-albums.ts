import {migrateLegacyTagPaths} from '@lumina/storage';
import {createHash,randomUUID} from 'node:crypto';
import {albumPrivacyScope,albumSubtree,type LuminaDatabase} from '@lumina/storage';
import {seal,unseal} from './vault-crypto.js';
type Snapshot={albums:Record<string,any>[];smart:Record<string,any>[];tags:Record<string,any>[];paths?:Record<string,any>[];members:Record<string,string[]>};
export class VaultAlbums{
 constructor(private db:LuminaDatabase,private key:()=>Buffer){}
 private read(id:string){const row=this.db.prepare('SELECT metadata FROM vault_album_groups WHERE id=?').get(id) as {metadata:string}|undefined;if(!row)throw new Error('加密相册不存在');const bytes=unseal(this.key(),Buffer.from(row.metadata,'base64'),'vault-album:'+id);try{return JSON.parse(bytes.toString()) as Snapshot;}finally{bytes.fill(0);}}
 list(){const stored=new Set((this.db.prepare('SELECT source_media_id AS id FROM vault_items').all() as {id:string}[]).map(row=>row.id));return (this.db.prepare('SELECT id,import_task_id AS taskId FROM vault_album_groups ORDER BY created_at DESC').all() as {id:string;taskId:string}[]).map(group=>{
  const saved=this.read(group.id),active=new Set((this.db.prepare('SELECT album_id AS id FROM album_privacy WHERE vault_group_id=?').all(group.id) as {id:string}[]).map(row=>row.id)),rows=saved.albums.filter(row=>active.has(row.id)),byId=new Map(rows.map(row=>[row.id,row])),seen=new Set<string>(),albums:{id:string;name:string;parentId:string|null;depth:number;path:string;count:number}[]=[];
  const children=new Map<string,Record<string,any>[]>();for(const row of rows){const list=children.get(row.parent_id)??[];list.push(row);children.set(row.parent_id,list);}
  const ordered=(rows:Record<string,any>[])=>rows.sort((a,b)=>String(a.name).localeCompare(String(b.name),undefined,{numeric:true}));
  const visit=(row:Record<string,any>,names:string[])=>{if(seen.has(row.id))return;seen.add(row.id);const path=[...names,row.name];albums.push({id:row.id,name:row.name,parentId:active.has(row.parent_id)?row.parent_id:null,depth:names.length,path:path.join(' / '),count:(saved.members[row.id]??[]).filter(id=>stored.has(id)).length});for(const child of ordered(children.get(row.id)??[]))visit(child,path);};
  for(const row of ordered(rows.filter(row=>!byId.has(row.parent_id))))visit(row,[]);for(const row of ordered(rows))visit(row,[]);return {...group,albums};
 }).filter(group=>group.albums.length);}
 private save(id:string,snapshot:Snapshot){const bytes=Buffer.from(JSON.stringify(snapshot));try{this.db.prepare('UPDATE vault_album_groups SET metadata=? WHERE id=?').run(seal(this.key(),bytes,'vault-album:'+id).toString('base64'),id);}finally{bytes.fill(0);}}
 allScopes(){return this.list().map(group=>({groupId:group.id,albumIds:group.albums.map(row=>row.id)}));}
 emptyPlan(groupId:string,albumId:string){const plan=this.restorePlan(groupId,albumId),snapshot=this.read(groupId);if(plan.ids.length)throw new Error('相册仍有加密媒体，请先移出并还原。');const mediaIds=[...new Set(plan.albumIds.flatMap(id=>snapshot.members[id]??[]))];return {...plan,mediaIds,revision:createHash('sha256').update(JSON.stringify({snapshot,plan})).digest('hex')};}
 deleteEmpty(groupId:string,albumId:string,revision:string){const plan=this.emptyPlan(groupId,albumId);if(plan.revision!==revision)throw new Error('相册内容已变化，请重新确认');const snapshot=this.read(groupId),removed=new Set(plan.albumIds);this.db.transaction(()=>{
  // Delete only encrypted records still owned by this group. Independently
  // restored children survive, and SQLite detaches their parent reference.
  this.db.prepare('DELETE FROM albums WHERE id IN(SELECT value FROM json_each(?)) AND id IN(SELECT album_id FROM album_privacy WHERE vault_group_id=?)').run(JSON.stringify(plan.albumIds),groupId);
  snapshot.albums=snapshot.albums.filter(row=>!removed.has(row.id));snapshot.smart=snapshot.smart.filter(row=>!removed.has(row.album_id));snapshot.paths=snapshot.paths?.filter(row=>!removed.has(row.album_id));snapshot.tags=snapshot.tags.filter(row=>!removed.has(row.album_id));for(const id of removed)delete snapshot.members[id];
  if(this.db.prepare('SELECT 1 FROM album_privacy WHERE vault_group_id=?').get(groupId))this.save(groupId,snapshot);else this.db.prepare('DELETE FROM vault_album_groups WHERE id=?').run(groupId);
 })();return {removed:plan.albumIds.length,mediaIds:plan.mediaIds};}
 restoreFinished(){for(const group of this.allScopes()){const snapshot=this.read(group.groupId);const ready=(id:string)=>(snapshot.members[id]??[]).every(mediaId=>!this.db.prepare('SELECT 1 FROM vault_items WHERE source_media_id=?').get(mediaId)&&this.db.prepare('SELECT 1 FROM media WHERE id=?').get(mediaId));const ids=group.albumIds.filter(id=>ready(id)&&((snapshot.members[id]?.length??0)>0||group.albumIds.every(ready)));if(ids.length)this.completeRestore(group.groupId,ids);}}
 prepare(albumId:string,revision:string,albumIds?:string[]){
 const scope=albumPrivacyScope(this.db,albumId,albumIds);if(scope.revision!==revision)throw new Error('相册内容已变化，请重新确认');
 const id=randomUUID(),ids=scope.albums.map(row=>row.id),selected=new Set(ids),json=JSON.stringify(ids),members:Record<string,string[]>={};
 const previousIds=[...new Set((this.db.prepare('SELECT vault_group_id AS id FROM album_privacy WHERE album_id IN(SELECT value FROM json_each(?)) AND vault_group_id IS NOT NULL').all(json) as {id:string}[]).map(row=>row.id))],previous=previousIds.map(group=>this.read(group));
 const originals=new Map(previous.flatMap(group=>group.albums.filter(row=>selected.has(row.id)).map(row=>[row.id,row] as const)));
 for(const album of scope.albums){const included=new Set([album.id]);let changed=true;while(changed){changed=false;for(const child of scope.albums)if(included.has(child.parent_id)&&!included.has(child.id)){included.add(child.id);changed=true;}}const media=new Set(albumPrivacyScope(this.db,album.id,ids).mediaIds);for(const old of previous)for(const child of old.albums)if(included.has(child.id))for(const mediaId of old.members[child.id]??[])media.add(mediaId);members[album.id]=[...media];}
 const smart=this.db.prepare('SELECT * FROM smart_albums WHERE album_id IN(SELECT value FROM json_each(?))').all(json) as Record<string,any>[],tags=this.db.prepare('SELECT * FROM album_tags WHERE album_id IN(SELECT value FROM json_each(?))').all(json) as Record<string,any>[];
 const paths=this.db.prepare('SELECT * FROM album_tag_paths WHERE album_id IN(SELECT value FROM json_each(?))').all(json) as Record<string,any>[];
 for(const group of previous){paths.push(...(group.paths??[]).filter(row=>selected.has(row.album_id)));smart.push(...group.smart.filter(row=>selected.has(row.album_id)));tags.push(...group.tags.filter(row=>selected.has(row.album_id)));}
 const snapshot:Snapshot={albums:scope.albums.map(row=>originals.get(row.id)??row),smart,tags,paths,members};
 const bytes=Buffer.from(JSON.stringify(snapshot)),metadata=seal(this.key(),bytes,'vault-album:'+id).toString('base64');bytes.fill(0);
 this.db.transaction(()=>{this.db.prepare('INSERT INTO vault_album_groups(id,metadata) VALUES(?,?)').run(id,metadata);for(const album of scope.albums){this.db.prepare('INSERT INTO album_privacy(album_id,vault_group_id) VALUES(?,?) ON CONFLICT(album_id) DO UPDATE SET vault_group_id=excluded.vault_group_id').run(album.id,id);this.db.prepare("UPDATE albums SET name='保险库相册',description='',manual_cover_media_id=NULL,cover_mode='auto' WHERE id=?").run(album.id);}this.db.prepare('DELETE FROM smart_albums WHERE album_id IN(SELECT value FROM json_each(?))').run(json);this.db.prepare('DELETE FROM album_tags WHERE album_id IN(SELECT value FROM json_each(?))').run(json);this.db.prepare('DELETE FROM album_tag_paths WHERE album_id IN(SELECT value FROM json_each(?))').run(json);for(const old of previousIds)if(!this.db.prepare('SELECT 1 FROM album_privacy WHERE vault_group_id=?').get(old))this.db.prepare('DELETE FROM vault_album_groups WHERE id=?').run(old);})();return {id,mediaIds:scope.mediaIds};
 }
 restorePlan(groupId:string,albumId:string){const snapshot=this.read(groupId),selected=new Set([albumId]);if(!snapshot.albums.some(row=>row.id===albumId))throw new Error('加密相册不存在');let changed=true;while(changed){changed=false;for(const row of snapshot.albums)if(selected.has(row.parent_id)&&!selected.has(row.id)){selected.add(row.id);changed=true;}}
 const albumIds=[...selected].filter(id=>Boolean(this.db.prepare('SELECT 1 FROM album_privacy WHERE album_id=? AND vault_group_id=?').get(id,groupId))),mediaIds=[...new Set(albumIds.flatMap(id=>snapshot.members[id]??[]))],entries=this.db.prepare('SELECT id,state FROM vault_items WHERE source_media_id IN(SELECT value FROM json_each(?))').all(JSON.stringify(mediaIds)) as {id:string;state:string}[];
 if(!albumIds.includes(albumId))throw new Error('加密相册不存在');
 if(entries.some(row=>!['sealed','restoring'].includes(row.state)))throw new Error('请先完成或取消未完成的相册加密任务');return {albumIds,mediaIds,ids:entries.map(row=>row.id)};
 }
 completeRestore(groupId:string,albumIds:string[]){const snapshot=this.read(groupId),ids=new Set(albumIds);this.db.transaction(()=>{for(const row of snapshot.albums)if(ids.has(row.id)){
 const current=this.db.prepare('SELECT vault_group_id AS id FROM album_privacy WHERE album_id=?').get(row.id) as {id:string}|undefined;if(current?.id!==groupId)continue;
 this.db.prepare('UPDATE albums SET name=?,description=?,cover_mode=?,manual_cover_media_id=? WHERE id=?').run(row.name,row.description,row.cover_mode,row.manual_cover_media_id&&this.db.prepare('SELECT 1 FROM media WHERE id=?').get(row.manual_cover_media_id)?row.manual_cover_media_id:null,row.id);this.db.prepare('UPDATE album_privacy SET vault_group_id=NULL WHERE album_id=?').run(row.id);
 }
 for(const table of ['smart_albums','album_tags','album_tag_paths'] as const)for(const row of table==='smart_albums'?snapshot.smart:table==='album_tags'?snapshot.tags:snapshot.paths??[])if(ids.has(row.album_id)){const columns=Object.keys(row);this.db.prepare(`INSERT OR IGNORE INTO ${table}(${columns.join(',')}) VALUES(${columns.map(()=>'?').join(',')})`).run(...columns.map(key=>row[key]));}
 migrateLegacyTagPaths(this.db,{albumIds});
 if(!this.db.prepare('SELECT 1 FROM album_privacy WHERE vault_group_id=?').get(groupId))this.db.prepare('DELETE FROM vault_album_groups WHERE id=?').run(groupId);
 })();}
}
