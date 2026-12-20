import {photoLiveIdentifiers,videoLiveIdentifiers} from './live-photo-identifiers.js';
import {androidLivePair} from './android-live-pair.js';
import path from 'node:path';
import {open} from 'node:fs/promises';
import type {LuminaDatabase} from '@lumina/storage';
import {rawMedia,queryRevision,noteLivePhotoChange} from '@lumina/storage';
type Candidate={id:string;file:string;identifier:string};
type VideoIndex={revision:number;byIdentifier:Map<string,Candidate[]>;unknown:Candidate[]};
type Clip={absolutePath:string;offset:number;length:number;videoId?:string};
export class LivePhotos{
 private directories=new Map<string,VideoIndex>();
 private cache=new Map<string,{revision:number;clip:Clip|null}>();private pending=new Map<string,Promise<Clip|null>>();
 constructor(private db:LuminaDatabase,private authorize:(id:string)=>void){}
 async read(id:string){
  this.authorize(id);const media=rawMedia(this.db,id);if(!media||media.kind!=='photo')return null;const revision=queryRevision(this.db),key=id+':'+media.fingerprint,cached=this.cache.get(key);let clip:Clip|null;
  if(cached?.revision===revision)clip=cached.clip;else{let work=this.pending.get(key);if(!work){work=this.detect(media.absolutePath);this.pending.set(key,work);}try{clip=await work;}finally{this.pending.delete(key);}this.cache.set(key,{revision,clip});if(this.cache.size>256)this.cache.delete(this.cache.keys().next().value!);}
  this.authorize(id);if(clip?.videoId)this.authorize(clip.videoId);
  let changed=0;if(clip){const companion=clip.videoId?rawMedia(this.db,clip.videoId):null;changed=this.db.prepare(`INSERT INTO live_photo_cache(media_id,fingerprint,companion_id,companion_fingerprint) VALUES(?,?,?,?) ON CONFLICT(media_id) DO UPDATE SET fingerprint=excluded.fingerprint,companion_id=excluded.companion_id,companion_fingerprint=excluded.companion_fingerprint WHERE fingerprint IS NOT excluded.fingerprint OR companion_id IS NOT excluded.companion_id OR companion_fingerprint IS NOT excluded.companion_fingerprint`).run(id,'v2:'+media.fingerprint,clip.videoId??null,companion?.fingerprint??null).changes;}
  else changed=this.db.prepare('DELETE FROM live_photo_cache WHERE media_id=?').run(id).changes;
  if(changed)noteLivePhotoChange(this.db);
  return clip;
 }
 private async detect(file:string):Promise<Clip|null>{
  if(!/\.(?:jpe?g|heic|heif|avif|png|webp)$/iu.test(file))return null;
  const input=await open(file,'r');try{
   const info=await input.stat(),head=Buffer.alloc(Math.min(info.size,2*1024*1024));await input.read(head,0,head.length,0);const text=head.toString('latin1');
   const offset=Number(/(?:MicroVideoOffset|MotionPhotoOffset)[\s=:"']+(\d+)/u.exec(text)?.[1]);
   const directoryLength=/<(?:\w+:)?Item\b[^>]*(?:Semantic=["']MotionPhoto["'][^>]*Length=["'](\d+)["']|Length=["'](\d+)["'][^>]*Semantic=["']MotionPhoto["'])/u.exec(text);
   const length=offset||Number(directoryLength?.[1]??directoryLength?.[2]);
   if(Number.isSafeInteger(length)&&length>16&&length<info.size){const at=info.size-length,probe=Buffer.alloc(16);await input.read(probe,0,16,at);if(probe.toString('ascii',4,8)==='ftyp')return {absolutePath:file,offset:at,length};}
   // Samsung MotionPhoto_Data normally precedes the MP4 stream. Read only a
   // bounded tail after an explicit motion-photo marker, never load the photo.
   if(/MotionPhoto|MicroVideo|MotionPhoto_Data/u.test(text)){
    const size=Math.min(info.size,16*1024*1024),tail=Buffer.alloc(size);await input.read(tail,0,size,info.size-size);const mark=tail.indexOf('MotionPhoto_Data');if(mark>=0){const ftyp=tail.indexOf('ftyp',mark+15),at=ftyp-4;if(ftyp>mark&&at>=0&&tail.readUInt32BE(at)>=16&&tail.readUInt32BE(at)<=256)return {absolutePath:file,offset:info.size-size+at,length:size-at};}
   }
   const photoIds=photoLiveIdentifiers(head);
   if(!photoIds.size){
    if(!/\.jpe?g$/iu.test(file))return null;
    const pair=await androidLivePair(this.db,file,input);
    return pair?{absolutePath:pair.video.file,offset:0,length:pair.video.bytes,videoId:pair.video.id}:null;
   }
   const directory=path.dirname(file),revision=queryRevision(this.db);
   let indexed=this.directories.get(directory);
   if(indexed?.revision!==revision){
    const rows=this.db.prepare("SELECT id,absolute_path AS file,metadata_json AS metadata FROM media m LEFT JOIN media_details d ON d.media_id=m.id WHERE m.kind='video' AND NOT EXISTS(SELECT 1 FROM trash_entries t WHERE t.media_id=m.id) AND COALESCE(d.missing,0)=0 AND m.absolute_path LIKE ? ESCAPE char(92)").all((directory+path.sep).replace(/[\\%_]/gu,'\\$&')+'%') as {id:string;file:string;metadata:string}[];
    indexed={revision,byIdentifier:new Map(),unknown:[]};
    for(const row of rows){
     if(!/\.(?:mov|mp4)$/iu.test(row.file)||path.dirname(row.file).toLocaleLowerCase()!==directory.toLocaleLowerCase())continue;
     let metadata;
     try{metadata=JSON.parse(row.metadata??'{}');}catch{continue;}
     const duration=Number(metadata?.duration);
     if(!(duration>0&&duration<=30))continue;
     const identifier=String(metadata.livePhotoIdentifier??'').toLowerCase();
     const candidate={id:row.id,file:row.file,identifier};
     if(!identifier){indexed.unknown.push(candidate);continue;}
     const list=indexed.byIdentifier.get(identifier)??[];
     list.push(candidate);indexed.byIdentifier.set(identifier,list);
    }
    this.directories.set(directory,indexed);
    if(this.directories.size>16)this.directories.delete(this.directories.keys().next().value!);
   }
   // The probe budget applies to unindexed video headers, never to known matches.
   const known=[...photoIds].flatMap(id=>indexed.byIdentifier.get(id)??[]);
   if(known.length>1)return null;
   const matched:Clip[]=[];
   for(const row of [...known,...indexed.unknown.slice(0,100)]){
    const metadataId=row.identifier;
    const video=await open(row.file,'r');try{const v=await video.stat(),size=Math.min(v.size,512*1024),first=Buffer.alloc(size),last=Buffer.alloc(size);await video.read(first,0,size,0);await video.read(last,0,size,v.size-size);
     const ids=videoLiveIdentifiers(Buffer.concat([first,last]));if(metadataId)ids.add(metadataId);
     if([...ids].some(id=>photoIds.has(id)))matched.push({absolutePath:row.file,offset:0,length:v.size,videoId:row.id});
    }finally{await video.close();}
    if(matched.length>1)return null;
   }
   return matched.length===1?matched[0]!:null;
  }finally{await input.close();}
 }

 clear(){this.cache.clear();this.directories.clear();}
}
