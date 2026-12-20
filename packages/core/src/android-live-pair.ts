import {open,type FileHandle} from 'node:fs/promises';
import path from 'node:path';
import {noteLivePhotoChange,type LuminaDatabase} from '@lumina/storage';
import {orderedScanReads,scanMetadataRead} from './scan-reads.js';

type FileRow={id:string;file:string;kind:string;fingerprint:string;bytes:number;mtime:number;duration:number|null;identifier:string|null};
const stem=(file:string)=>file.slice(0,-path.extname(file).length);

// Some exported live photos store a vendor JSON record after JPEG EOI
// and after the movie data. Never infer a pair from a matching stem alone.
export function androidLiveIdentifier(bytes:Buffer){
 if(!bytes.includes('com.android.camera.livephoto'))return null;
 const ids=new Set<string>();
 for(const match of bytes.toString('latin1').matchAll(/"com\.android\.camera\.livephoto"\s*:\s*"([a-fA-F0-9]{16,64})"/gu)){
  const id=match[1]!.toLowerCase();
  if(/^(.)\1+$/u.test(id))return null;
  ids.add(id);
 }
 return ids.size===1?[...ids][0]!:null;
}

async function readIdentifier(row:FileRow,existing?:FileHandle){
 const file=existing??await open(row.file,'r');
 try{
  const info=await file.stat();
  if(!info.isFile()||info.size!==row.bytes||Math.abs(info.mtimeMs-row.mtime)>1)return null;
  const tail=Buffer.alloc(Math.min(info.size,64*1024));
  const {bytesRead}=await file.read(tail,0,tail.length,info.size-tail.length);
  return bytesRead===tail.length?androidLiveIdentifier(tail):null;
 }finally{if(!existing)await file.close();}
}

function candidates(db:LuminaDatabase,file:string){
 const base=stem(file);
 const rows=db.prepare(`SELECT m.id,m.absolute_path AS file,m.kind,m.fingerprint,m.size_bytes AS bytes,m.modified_at_ms AS mtime,
   json_extract(d.metadata_json,'$.duration') AS duration,json_extract(d.metadata_json,'$.livePhotoIdentifier') AS identifier
   FROM media m LEFT JOIN media_details d ON d.media_id=m.id
   WHERE m.absolute_path COLLATE NOCASE IN (?,?,?) AND COALESCE(d.missing,0)=0
   AND NOT EXISTS(SELECT 1 FROM trash_entries t WHERE t.media_id=m.id)`).all(base+'.jpg',base+'.jpeg',base+'.mp4') as FileRow[];
 if(rows.length!==2)return;
 const photo=rows.find(row=>row.kind==='photo'&&/\.jpe?g$/iu.test(row.file));
 const video=rows.find(row=>row.kind==='video'&&/\.mp4$/iu.test(row.file));
 if(!photo||!video||photo.identifier||video.identifier||!(Number(video.duration)>0&&Number(video.duration)<=30))return;
 if(path.dirname(photo.file)!==path.dirname(video.file))return;
 return {photo,video};
}

export async function androidLivePair(db:LuminaDatabase,file:string,input?:FileHandle){
 const pair=candidates(db,file);
 if(!pair)return;
 const {photo,video}=pair;
 if(input&&photo.file!==file)return;
 if(!input&&db.prepare('SELECT 1 FROM live_photo_cache WHERE media_id=? AND fingerprint=? AND companion_id=? AND companion_fingerprint=?')
   .get(photo.id,'v2:'+photo.fingerprint,video.id,video.fingerprint))return;
 const id=await readIdentifier(photo,input);
 if(!id||await readIdentifier(video)!==id||!db.open)return;
 if(!input)return pair; // Ordered scan results are rechecked immediately before commit.
 const current=candidates(db,file);
 if(!current||current.photo.id!==photo.id||current.video.id!==video.id||
    current.photo.fingerprint!==photo.fingerprint||current.video.fingerprint!==video.fingerprint)return;
 return pair;
}

// Limit full scans to stems with both files. Incremental scans may see
// just the new half, so look up the other half through the path index.
export async function indexAndroidLivePairs(db:LuminaDatabase,files:string[],partial:boolean,running:()=>boolean){
 const videos=new Map<string,string>();
 for(const file of files)if(/\.mp4$/iu.test(file))videos.set(stem(file).toLowerCase(),file);
 if(!partial&&!videos.size)return;
 const paths=new Map<string,string>(partial?videos:undefined);
 for(const file of files)if(/\.jpe?g$/iu.test(file)){
  const key=stem(file).toLowerCase();
  if(partial||videos.has(key))paths.set(key,file);
 }
 if(!paths.size)return;
 const save=db.prepare(`INSERT INTO live_photo_cache(media_id,fingerprint,companion_id,companion_fingerprint) VALUES(?,?,?,?)
  ON CONFLICT(media_id) DO UPDATE SET fingerprint=excluded.fingerprint,companion_id=excluded.companion_id,companion_fingerprint=excluded.companion_fingerprint`);
 for await(const result of orderedScanReads([...paths.values()],file=>scanMetadataRead(false,async()=>running()?androidLivePair(db,file):undefined))){
  if(!running())break;
  if(!result.value)continue;
  const {photo,video}=result.value;
  const current=candidates(db,photo.file);
  if(!current||current.photo.id!==photo.id||current.video.id!==video.id||
     current.photo.fingerprint!==photo.fingerprint||current.video.fingerprint!==video.fingerprint)continue;
  save.run(photo.id,'v2:'+photo.fingerprint,video.id,video.fingerprint);
  noteLivePhotoChange(db);
 }
}
