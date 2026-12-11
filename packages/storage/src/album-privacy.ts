import {tagFamilySql} from './tag-hierarchy.js';
import {createHash} from 'node:crypto';
import {smartRuleJsonSql} from './tag-paths.js';
import type {LuminaDatabase} from './index.js';
import {albumMatchSql,reconcileAllCovers} from './organization.js';
import {refreshMediaStats} from './repository.js';
export function initializeAlbumPrivacy(db:LuminaDatabase){
 const view=db.prepare("SELECT sql FROM sqlite_master WHERE type='view' AND name='album_private_media'").get() as {sql:string}|undefined;
 if(view&&!view.sql.includes('seed.ancestor'))db.exec('DROP VIEW album_private_media');
 db.exec(`
 CREATE TABLE IF NOT EXISTS album_privacy(album_id TEXT PRIMARY KEY REFERENCES albums(id) ON DELETE CASCADE,hidden INTEGER,vault_group_id TEXT);
 CREATE TABLE IF NOT EXISTS vault_album_groups(id TEXT PRIMARY KEY,metadata TEXT NOT NULL,import_task_id TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE VIEW IF NOT EXISTS album_private_tree AS WITH RECURSIVE tree(id,hidden) AS (
 SELECT a.id,COALESCE(p.hidden,0) FROM albums a LEFT JOIN album_privacy p ON p.album_id=a.id WHERE a.parent_id IS NULL OR NOT EXISTS(SELECT 1 FROM albums parent WHERE parent.id=a.parent_id)
 UNION ALL SELECT a.id,COALESCE(p.hidden,t.hidden) FROM albums a JOIN tree t ON a.parent_id=t.id LEFT JOIN album_privacy p ON p.album_id=a.id
 ) SELECT t.id,t.hidden,p.vault_group_id FROM tree t LEFT JOIN album_privacy p ON p.album_id=t.id;
 CREATE VIEW IF NOT EXISTS album_private_media AS
 WITH hidden_smart AS MATERIALIZED (
 SELECT s.album_id,s.rule_json FROM smart_albums s JOIN album_private_tree t ON t.id=s.album_id WHERE t.hidden=1 OR t.vault_group_id IS NOT NULL
 ), matched AS (
 SELECT DISTINCT s.album_id,mt.media_id AS id FROM hidden_smart s JOIN media_tags mt JOIN (${tagFamilySql}) seed ON seed.id=mt.tag_id JOIN media m ON m.id=mt.media_id WHERE seed.ancestor IN(SELECT value FROM json_each(s.rule_json,'$.tags') UNION SELECT json_extract(value,'$.tagId') FROM json_each(s.rule_json,'$.tagFilters')) AND ${smartRuleJsonSql('s.rule_json')}
 )
 SELECT am.media_id AS id FROM album_media am JOIN album_private_tree t ON t.id=am.album_id WHERE t.hidden=1 OR t.vault_group_id IS NOT NULL
 UNION SELECT id FROM matched;

 `);
 for(const operation of ['INSERT','DELETE']){const row=operation==='INSERT'?'NEW':'OLD';db.exec(`CREATE TRIGGER IF NOT EXISTS invalidate_private_album_media_${operation.toLowerCase()} BEFORE ${operation} ON album_media WHEN EXISTS(SELECT 1 FROM album_private_tree WHERE id=${row}.album_id AND (hidden=1 OR vault_group_id IS NOT NULL)) BEGIN DELETE FROM settings WHERE key='media_stats';END;`);}
 db.exec(`CREATE TRIGGER IF NOT EXISTS invalidate_album_privacy_delete BEFORE DELETE ON album_privacy WHEN OLD.hidden=1 BEGIN DELETE FROM settings WHERE key='media_stats';END;
 CREATE TRIGGER IF NOT EXISTS invalidate_album_privacy_parent AFTER UPDATE OF parent_id ON albums WHEN EXISTS(SELECT 1 FROM album_privacy WHERE hidden=1) BEGIN DELETE FROM settings WHERE key='media_stats';END;`);
 for(const operation of ['INSERT','DELETE']){const row=operation==='INSERT'?'NEW':'OLD';db.exec(`CREATE TRIGGER IF NOT EXISTS queue_windows_album_media_${operation.toLowerCase()} AFTER ${operation} ON album_media WHEN EXISTS(SELECT 1 FROM album_private_tree WHERE id=${row}.album_id AND hidden=1) BEGIN INSERT OR IGNORE INTO windows_visibility_queue(media_id) SELECT id FROM media WHERE id=${row}.media_id;END;`);}
}
export const albumHiddenSql=(alias='m')=>`(EXISTS(SELECT 1 FROM main.album_privacy WHERE hidden=1 OR vault_group_id IS NOT NULL) AND ${alias}.id IN(SELECT id FROM main.album_private_media))`;
export function albumPrivacyMap(db:LuminaDatabase){return new Map((db.prepare('SELECT id,hidden,vault_group_id AS vaultGroupId FROM main.album_private_tree').all() as {id:string;hidden:number;vaultGroupId:string|null}[]).map(row=>[row.id,{hiddenByAlbum:Boolean(row.hidden),encryptedAlbum:Boolean(row.vaultGroupId)}]));}
export function albumSubtree(db:LuminaDatabase,id:string){const rows=db.prepare(`WITH RECURSIVE subtree(id) AS(SELECT id FROM albums WHERE id=? UNION SELECT a.id FROM albums a JOIN subtree t ON a.parent_id=t.id) SELECT a.* FROM albums a JOIN subtree t ON t.id=a.id ORDER BY a.id`).all(id) as Record<string,any>[];if(!rows.length)throw new Error('相册不存在');return rows;}
export function albumPrivacyScope(db:LuminaDatabase,id:string,albumIds?:string[]){
 const included=albumIds?new Set(albumIds):null,albums=albumSubtree(db,id).filter(album=>!included||included.has(album.id)),media=new Map<string,{id:string;size:number;fingerprint:string}>();
 for(const album of albums){const match=albumMatchSql(db,album.id),rows=db.prepare(`SELECT m.id,m.size_bytes AS size,m.fingerprint FROM media m WHERE m.kind IN('photo','video') AND NOT EXISTS(SELECT 1 FROM trash_entries t WHERE t.media_id=m.id) AND NOT EXISTS(SELECT 1 FROM media_details d WHERE d.media_id=m.id AND d.missing=1) AND ${match.where}`).all(...match.parameters) as {id:string;size:number;fingerprint:string}[];album.mediaCount=rows.length;for(const row of rows)media.set(row.id,row);}
 const items=[...media.values()].sort((a,b)=>a.id.localeCompare(b.id));const revision=createHash('sha256').update(JSON.stringify({albums,items})).digest('hex');
 return {albums,mediaIds:items.map(row=>row.id),count:items.length,bytes:items.reduce((sum,row)=>sum+row.size,0),revision};
}
export function setAlbumHidden(db:LuminaDatabase,id:string,hidden:boolean,revision:string,albumIds?:string[]){const scope=albumPrivacyScope(db,id,albumIds);if(scope.revision!==revision)throw new Error('相册内容已变化，请重新确认');if(scope.albums.some(row=>db.prepare('SELECT 1 FROM album_privacy WHERE album_id=? AND vault_group_id IS NOT NULL').get(row.id)))throw new Error('请先在保险库中移出加密相册');db.transaction(()=>{const save=db.prepare('INSERT INTO album_privacy(album_id,hidden) VALUES(?,?) ON CONFLICT(album_id) DO UPDATE SET hidden=excluded.hidden');for(const row of scope.albums)save.run(row.id,Number(hidden));db.prepare('INSERT OR IGNORE INTO windows_visibility_queue(media_id) SELECT id FROM media WHERE id IN(SELECT value FROM json_each(?))').run(JSON.stringify(scope.mediaIds));refreshMediaStats(db);reconcileAllCovers(db);})();return {count:scope.count,albums:scope.albums.length};}
