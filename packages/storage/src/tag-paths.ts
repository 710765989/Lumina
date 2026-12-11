import type {TagFilter} from '@lumina/contracts';
import type {LuminaDatabase} from './index.js';

// Names are presentation only. JSON arrays of stable IDs identify occurrences,
// even when names contain slashes or a shared tag is renamed.
export function initializeTagPaths(db:LuminaDatabase){
 db.exec(`CREATE TABLE IF NOT EXISTS media_tag_paths(
  media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  path_json TEXT NOT NULL CHECK(json_valid(path_json)),source TEXT NOT NULL DEFAULT 'user',
  PRIMARY KEY(media_id,path_json));
  CREATE INDEX IF NOT EXISTS idx_media_tag_paths_tag ON media_tag_paths(tag_id,media_id);
  CREATE INDEX IF NOT EXISTS idx_media_tag_paths_path ON media_tag_paths(path_json,media_id);
  CREATE TABLE IF NOT EXISTS album_tag_paths(album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,path_json TEXT NOT NULL CHECK(json_valid(path_json)),PRIMARY KEY(album_id,path_json));
  CREATE INDEX IF NOT EXISTS idx_album_tag_paths_tag ON album_tag_paths(tag_id,album_id);`);
 if(!(db.prepare('PRAGMA table_info(media_tag_paths)').all() as {name:string}[]).some(row=>row.name==='source'))db.exec("ALTER TABLE media_tag_paths ADD COLUMN source TEXT NOT NULL DEFAULT 'user'");
 db.exec('CREATE INDEX IF NOT EXISTS idx_media_tag_paths_source ON media_tag_paths(source,media_id)');
}
export function validateTagPath(db:LuminaDatabase,tagId:string,path:readonly string[]){
 if(!path.length||path.length>5||path.at(-1)!==tagId||new Set(path).size!==path.length)throw new Error('标签路径无效，请重新选择');
 const tag=db.prepare('SELECT root_reference AS root FROM tags WHERE id=?'),edge=db.prepare('SELECT 1 FROM tag_edges WHERE parent_id=? AND child_id=?');
 for(let i=0;i<path.length;i++){const row=tag.get(path[i]) as {root:number}|undefined;if(!row||i>0&&!edge.get(path[i-1],path[i]))throw new Error('标签层级已变化，请重新选择');}
 if(!(tag.get(path[0]) as {root:number}).root&&db.prepare('SELECT 1 FROM tag_edges WHERE child_id=?').get(path[0]))throw new Error('请选择完整的标签路径');
}
export function pathPrefix(prefix:readonly string[],path:readonly string[]){return prefix.length<=path.length&&prefix.every((id,i)=>id===path[i]);}
export function addMediaTagPath(db:LuminaDatabase,mediaId:string,tagId:string,path:string[],trusted=false){
 if(!trusted)validateTagPath(db,tagId,path);
 const rows=db.prepare('SELECT path_json AS path FROM media_tag_paths WHERE media_id=?').all(mediaId) as {path:string}[];
 if(rows.some(row=>pathPrefix(path,JSON.parse(row.path))))return false;
 return Boolean(db.prepare('INSERT OR IGNORE INTO media_tag_paths(media_id,tag_id,path_json) VALUES(?,?,?)').run(mediaId,tagId,JSON.stringify(path)).changes);
}
export function removeMediaTagPath(db:LuminaDatabase,mediaId:string,path:string[],branch=false){
 const rows=db.prepare('SELECT path_json AS path FROM media_tag_paths WHERE media_id=?').all(mediaId) as {path:string}[];
 const selected=rows.filter(row=>branch?pathPrefix(path,JSON.parse(row.path)):row.path===JSON.stringify(path));
 const managed=db.prepare("SELECT 1 FROM media_tag_paths p WHERE p.media_id=? AND p.path_json=? AND (p.source='directory' OR EXISTS(SELECT 1 FROM directory_media_tags d WHERE d.media_id=p.media_id AND d.tag_id=p.tag_id))");
 if(selected.some(row=>managed.get(mediaId,row.path)))throw new Error('该标签由目录规则提供，请在目录设置中修改');
 const remove=db.prepare('DELETE FROM media_tag_paths WHERE media_id=? AND path_json=?');
 for(const row of selected)remove.run(mediaId,row.path);
}
// Called after graph edits. Preserve the selected suffix when an old parent
// reference disappears; never silently attach it to another parent branch.
export function repairMediaTagPaths(db:LuminaDatabase){
 const ids=new Set((db.prepare('SELECT id FROM tags').all() as {id:string}[]).map(row=>row.id));
 const edges=new Set((db.prepare('SELECT parent_id AS p,child_id AS c FROM tag_edges').all() as {p:string;c:string}[]).map(row=>JSON.stringify([row.p,row.c])));
 const normalize=(input:string[])=>{let path=input.filter(id=>ids.has(id));for(let i=path.length-1;i>0;i--)if(!edges.has(JSON.stringify([path[i-1],path[i]]))){path=path.slice(i);break;}return path;};
 for(const [table,owner] of [['media_tag_paths','media_id'],['album_tag_paths','album_id']] as const){
  const rows=db.prepare(`SELECT ${owner} AS owner,path_json AS path,${table==='media_tag_paths'?'source':"'user'"} AS source FROM ${table}`).all() as {owner:string;path:string;source:string}[];
  const remove=db.prepare(`DELETE FROM ${table} WHERE ${owner}=? AND path_json=?`),insert=db.prepare(`INSERT OR IGNORE INTO ${table}(${owner},tag_id,path_json${table==='media_tag_paths'?',source':''}) VALUES(?,?,?${table==='media_tag_paths'?',?':''})`);
  for(const row of rows){const path=normalize(JSON.parse(row.path));if(JSON.stringify(path)!==row.path){remove.run(row.owner,row.path);if(path.length)insert.run(row.owner,path.at(-1),JSON.stringify(path),...(table==='media_tag_paths'?[row.source]:[]));}}
 }
 for(const row of db.prepare('SELECT album_id AS id,rule_json AS rule FROM smart_albums').all() as {id:string;rule:string}[]){const rule=JSON.parse(row.rule);let changed=false;for(const key of ['tagFilters','notTagFilters'])if(rule[key])rule[key]=rule[key].flatMap((filter:TagFilter)=>{if(!ids.has(filter.tagId)){changed=true;return [];}if(!filter.pathIds)return [filter];const path=normalize(filter.pathIds);if(JSON.stringify(path)!==JSON.stringify(filter.pathIds)){changed=true;return [{...filter,pathIds:path}];}return [filter];});if(changed)db.prepare('UPDATE smart_albums SET rule_json=? WHERE album_id=?').run(JSON.stringify(rule),row.id);}

}
export function tagFilterSql(filter:TagFilter,alias='m'):{where:string;parameters:string[]}{
 if(!filter.pathIds&&!filter.exact)return {where:`(${alias}.id IN(SELECT media_id FROM media_tags WHERE tag_id=?) OR ${alias}.id IN(SELECT mt.media_id FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id WHERE COALESCE(o.source,'user')<>'ancestor' AND mt.tag_id IN(WITH RECURSIVE branch(id) AS(SELECT ? UNION SELECT e.child_id FROM branch b JOIN tag_edges e ON e.parent_id=b.id) SELECT id FROM branch)))`,parameters:[filter.tagId,filter.tagId]};
 const path=filter.pathIds,conditions=['1'];const parameters:string[]=[];
 if(path){const json=JSON.stringify(path);if(filter.exact){conditions.push('p.path_json=?');parameters.push(json);}else{conditions.push('(p.path_json=? OR (p.path_json>=? AND p.path_json<?))');parameters.push(json,json.slice(0,-1)+',',json.slice(0,-1)+'-');}}
 else {conditions.push('p.tag_id=?');parameters.push(filter.tagId);}
 // Legacy direct associations deliberately apply to every current path. They
 // remain distinguishable in the editor rather than being assigned a guess.
 const legacy=filter.exact?'mt.tag_id=?':`mt.tag_id IN(WITH RECURSIVE branch(id) AS(SELECT ? UNION SELECT e.child_id FROM branch b JOIN tag_edges e ON e.parent_id=b.id) SELECT id FROM branch)`;
 parameters.push(filter.tagId);
 return {where:`(${alias}.id IN(SELECT p.media_id FROM media_tag_paths p WHERE ${conditions.join(' AND ')}) OR ${alias}.id IN(SELECT mt.media_id FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id WHERE COALESCE(o.source,'user')<>'ancestor' AND ${legacy}))`,parameters};
}
// Same semantics for persisted smart rules used to calculate account ACLs.
// The account reader qualifies these tables to main before creating its views.
export function smartRuleJsonSql(rule:string,alias='m'){
 const matches=(filter:string)=>`(CASE WHEN json_type(${filter},'$.pathIds') IS NULL AND COALESCE(json_extract(${filter},'$.exact'),0)=0 THEN (EXISTS(SELECT 1 FROM media_tags mt WHERE mt.media_id=${alias}.id AND mt.tag_id=json_extract(${filter},'$.tagId')) OR EXISTS(SELECT 1 FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id WHERE mt.media_id=${alias}.id AND COALESCE(o.source,'user')<>'ancestor' AND mt.tag_id IN(WITH RECURSIVE branch(id) AS(SELECT json_extract(${filter},'$.tagId') UNION SELECT e.child_id FROM branch b JOIN tag_edges e ON e.parent_id=b.id) SELECT id FROM branch))) ELSE (EXISTS(SELECT 1 FROM media_tag_paths path_match WHERE path_match.media_id=${alias}.id AND (
  (json_type(${filter},'$.pathIds')='array' AND NOT EXISTS(SELECT 1 FROM json_each(${filter},'$.pathIds') prefix WHERE json_extract(path_match.path_json,'$['||prefix.key||']') IS NOT prefix.value) AND (COALESCE(json_extract(${filter},'$.exact'),0)=0 OR path_match.path_json=json_extract(${filter},'$.pathIds')))
  OR (json_type(${filter},'$.pathIds') IS NULL AND path_match.tag_id=json_extract(${filter},'$.tagId'))))
 OR EXISTS(SELECT 1 FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id WHERE mt.media_id=${alias}.id AND COALESCE(o.source,'user')<>'ancestor' AND (
  mt.tag_id=json_extract(${filter},'$.tagId') OR COALESCE(json_extract(${filter},'$.exact'),0)=0 AND mt.tag_id IN(WITH RECURSIVE branch(id) AS(SELECT json_extract(${filter},'$.tagId') UNION SELECT e.child_id FROM branch b JOIN tag_edges e ON e.parent_id=b.id) SELECT id FROM branch)))
 OR (json_type(${filter},'$.pathIds') IS NULL AND COALESCE(json_extract(${filter},'$.exact'),0)=0 AND EXISTS(SELECT 1 FROM media_tags mt WHERE mt.media_id=${alias}.id AND mt.tag_id=json_extract(${filter},'$.tagId')))) END)`;
 const positive=`SELECT json_object('tagId',value) AS value FROM json_each(${rule},'$.tags') UNION ALL SELECT value FROM json_each(${rule},'$.tagFilters')`;
 const negative=`SELECT json_object('tagId',value) AS value FROM json_each(${rule},'$.notTags') UNION ALL SELECT value FROM json_each(${rule},'$.notTagFilters')`;
 return `(EXISTS(SELECT 1 FROM (${positive})) AND (CASE WHEN json_extract(${rule},'$.relation')='OR' THEN EXISTS(SELECT 1 FROM (${positive}) criterion WHERE ${matches('criterion.value')}) ELSE NOT EXISTS(SELECT 1 FROM (${positive}) criterion WHERE NOT ${matches('criterion.value')}) END) AND NOT EXISTS(SELECT 1 FROM (${negative}) criterion WHERE ${matches('criterion.value')}) AND ${alias}.id NOT IN(SELECT value FROM json_each(${rule},'$.excludedMediaIds')))`;
}
export type MediaTagAssignment={id:string;name:string;englishName:string;key:string;path:string;pathIds?:string[];legacy:boolean;inherited?:boolean;coveredByDescendants?:boolean;descendantPaths?:string[];count:number};
export function mediaTagAssignments(db:LuminaDatabase,mediaIds:readonly string[],byMedia?:Record<string,MediaTagAssignment[]>):MediaTagAssignment[]{
 if(!mediaIds.length)return [];
 const scope=JSON.stringify(mediaIds);
 const tags=new Map((db.prepare(`WITH selected AS(SELECT value AS id FROM json_each(?)),relevant(id) AS(SELECT tag_id FROM media_tags WHERE media_id IN(SELECT id FROM selected) UNION SELECT j.value FROM media_tag_paths p,json_each(p.path_json) j WHERE p.media_id IN(SELECT id FROM selected)) SELECT id,name,english_name AS englishName FROM tags WHERE id IN(SELECT id FROM relevant)`).all(scope) as {id:string;name:string;englishName:string}[]).map(row=>[row.id,row]));
 const result=new Map<string,MediaTagAssignment&{owners:Set<string>;children:Set<string>;directOwners:Set<string>;coveredOwners:Set<string>}>();
 const put=(mediaId:string,id:string,pathIds?:string[],inherited=false,child?:string)=>{const tag=tags.get(id);if(!tag)return;const key=pathIds?JSON.stringify(pathIds):`legacy:${id}`,path=pathIds?pathIds.map(id=>tags.get(id)?.name??'').join(' > '):`${tag.name}（所有路径）`;let entry=result.get(key);if(!entry){entry={...tag,key,path,pathIds,legacy:!pathIds,inherited,count:0,owners:new Set(),children:new Set(),directOwners:new Set(),coveredOwners:new Set()};result.set(key,entry);}if(!inherited){entry.inherited=false;entry.directOwners.add(mediaId);}entry.owners.add(mediaId);if(child){entry.children.add(child);entry.coveredOwners.add(mediaId);}};
 const paths=db.prepare('SELECT media_id AS mediaId,path_json AS path FROM media_tag_paths WHERE media_id IN(SELECT value FROM json_each(?))').all(scope) as {mediaId:string;path:string}[];
 for(const row of paths){const path=JSON.parse(row.path) as string[];for(let i=1;i<=path.length;i++)put(row.mediaId,path[i-1]!,path.slice(0,i),i<path.length,i<path.length?path.map(id=>tags.get(id)?.name??'').join(' > '):undefined);}
 const legacy=db.prepare(`SELECT mt.media_id AS mediaId,mt.tag_id AS tagId FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id WHERE mt.media_id IN(SELECT value FROM json_each(?)) AND COALESCE(o.source,'user')<>'ancestor'`).all(scope) as {mediaId:string;tagId:string}[];
 for(const row of legacy)put(row.mediaId,row.tagId);
 // Compact only the presentation. Explicit prefixes remain stored and available
 // for exact/branch removal, and for reappearing after a descendant is removed.
 return [...result.values()].map(({owners,children,directOwners,coveredOwners,...row})=>{const entry={...row,count:owners.size,coveredByDescendants:coveredOwners.size===owners.size,descendantPaths:[...children]};if(byMedia)for(const id of owners)(byMedia[id]??=[]).push({...entry,count:1,inherited:!directOwners.has(id),coveredByDescendants:coveredOwners.has(id)});return entry;}).sort((a,b)=>a.path.localeCompare(b.path));
}

export function ordinaryAlbumTagPaths(db:LuminaDatabase,albumId:string):string[][]{
 return (db.prepare(`WITH RECURSIVE parents(id) AS(SELECT id FROM albums WHERE id=? UNION SELECT a.parent_id FROM albums a JOIN parents p ON a.id=p.id WHERE a.parent_id IS NOT NULL) SELECT DISTINCT path_json AS path FROM album_tag_paths WHERE album_id IN(SELECT id FROM parents)`).all(albumId) as {path:string}[]).map(row=>JSON.parse(row.path));
}
