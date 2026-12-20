import {forgetCache} from './cache-inventory.js';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {rm} from 'node:fs/promises';
import {rawMedia,type LuminaDatabase} from '@lumina/storage';
import type {MediaRecord} from '@lumina/contracts';
import {removeMediaThumbnails,thumbnailCachePath} from './thumbnail.js';
type CacheMedia=Pick<MediaRecord,'id'|'fingerprint'>;
type CleanupRow={key:string;value:string};

function cacheNames(media:CacheMedia){return ['',':sdr-v2'].flatMap(suffix=>[false,true].map(full=>`preview-${createHash('sha256').update(`${media.id}:${media.fingerprint}:preview-v1:${full?'full':'screen'}${suffix}`).digest('hex')}.png`).concat([`preview-${createHash('sha256').update(`${media.id}:${media.fingerprint}:preview-network-v1:screen${suffix}`).digest('hex')}.webp`])).concat(['h264-v1','hover-v1','h264-sdr-v2','hover-sdr-v2','browser-mp4-v1'].map(version=>`playback-${createHash('sha256').update(`${media.id}:${media.fingerprint}:${version}`).digest('hex')}.mp4`));}
function validName(name:string){return /^(?:preview-[a-f0-9]{64}\.(?:png|webp)|playback-[a-f0-9]{64}\.mp4|[\w-]+-[a-f0-9]{16}\.jpg)$/u.test(name);}
export function registerMediaCache(db:LuminaDatabase,id:string,target:string){
 const name=path.basename(target);if(!validName(name) || !rawMedia(db,id))return;
 const key=`media-cache:${id}`,saved=db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(key) as {value:string}|undefined;
 const names:string[]=saved?JSON.parse(saved.value):[];if(names.includes(name))return;
 db.prepare('INSERT INTO settings(key,value_json) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run(key,JSON.stringify([...names,name]));
}

// Persist deletion-specific work. No recursive cache scan or synchronous cleanup
// in the UI deletion path; locked files remain queued for the next startup.
export class MediaCacheCleanup{
 private timer?:ReturnType<typeof setTimeout>;private work?:Promise<void>;private closed=false;private rerun=false;private suspended=false;private items=new Map<string,Promise<void>>();private backgroundBlocked=()=>false;
 constructor(private db:LuminaDatabase,private root?:string){}
 deferWhile(blocked:()=>boolean){this.backgroundBlocked=blocked;}
 setRoot(root:string){this.root=root;}
 async suspend(){this.suspended=true;clearTimeout(this.timer);this.timer=undefined;if(this.work)await this.work;await Promise.all([...this.items.values()]);}
 resume(){this.suspended=false;this.schedule();}
 start(){this.closed=false;this.schedule();}
 close(){this.closed=true;clearTimeout(this.timer);this.timer=undefined;}
 enqueue(media:CacheMedia){
  if(!this.root)return;this.closed=false;if(this.work)this.rerun=true;
  const saved=this.db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(`media-cache:${media.id}`) as {value:string}|undefined;
  const names=[...new Set([...(saved?JSON.parse(saved.value) as string[]:[]),...cacheNames(media),path.basename(thumbnailCachePath(this.root,media))])].filter(validName);
  this.db.prepare('INSERT INTO settings(key,value_json) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run(`cache-cleanup:${media.id}`,JSON.stringify({id:media.id,names}));
  this.db.prepare('DELETE FROM settings WHERE key=?').run(`media-cache:${media.id}`);this.schedule();
 }
 private schedule(){if(this.timer || this.suspended || this.closed || !this.db.open || !this.root)return;this.timer=setTimeout(()=>{this.timer=undefined;void this.flush();},this.backgroundBlocked()?250:0);}
 // Vault imports must wait only for this media's plaintext, not every old
 // deletion in the durable queue. Share per-item work with the background drain.
 async flushMedia(id:string):Promise<void>{
  if(this.suspended || this.closed || !this.db.open || !this.root)return;
  const row=this.db.prepare('SELECT key,value_json AS value FROM settings WHERE key=?').get(`cache-cleanup:${id}`) as CleanupRow|undefined;
  if(row)await this.clean(row);
 }
 private clean(row:CleanupRow):Promise<void>{
  const existing=this.items.get(row.key);if(existing)return existing;
  if((this.db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(row.key) as {value:string}|undefined)?.value!==row.value)return Promise.resolve();
  const root=this.root!;
  const work=(async()=>{
   const job=JSON.parse(row.value) as {id:string;names:string[]};
   try{
    if(!rawMedia(this.db,job.id)){await removeMediaThumbnails(root,job.id,file=>forgetCache(this.db,file));for(const name of job.names)if(validName(name)){await rm(path.join(root,name),{force:true});forgetCache(this.db,path.join(root,name));}}
    if(!this.closed && this.db.open)this.db.prepare('DELETE FROM settings WHERE key=? AND value_json=?').run(row.key,row.value);
   }catch(error){if(!this.closed && this.db.open)this.db.prepare('UPDATE settings SET value_json=? WHERE key=? AND value_json=?').run(JSON.stringify({...job,error:(error as Error).message}),row.key,row.value);}
  })().finally(()=>{if(this.items.get(row.key)===work)this.items.delete(row.key);});
  this.items.set(row.key,work);return work;
 }
 async flush():Promise<void>{
  if(this.work)return this.work;if(this.suspended || this.closed || !this.db.open || !this.root)return;if(this.backgroundBlocked()){this.schedule();return;}
  this.work=(async()=>{
   const rows=this.db.prepare("SELECT key,value_json AS value FROM settings WHERE key LIKE 'cache-cleanup:%'").all() as CleanupRow[];
   for(const row of rows){if(this.closed || this.suspended || !this.db.open)return;if(this.backgroundBlocked()){this.rerun=true;return;}await this.clean(row);}
  })().finally(()=>{this.work=undefined;if(this.rerun && !this.closed && this.db.open){this.rerun=false;this.schedule();}});return this.work;
 }
}
