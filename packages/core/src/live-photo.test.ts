import {it,expect,beforeEach,afterEach,vi} from 'vitest';
import {mkdtemp,writeFile,stat,rm,readdir,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {openDatabase,type LuminaDatabase,listMedia,searchMedia,searchMediaIds,searchPlaybackIds,createAlbum,albumMediaIds,createTag,removeMediaFromIndex,addLibraryRoot,clearMediaExclusions,queryRevision} from '@lumina/storage';
import {scanDirectory} from './index.js';
import {LivePhotos} from './live-photo.js';
import {indexAndroidLivePairs} from './android-live-pair.js';
import {LibraryService} from './service.js';
import {AccountReader} from './account-reader.js';

let root:string,db:LuminaDatabase,live:LivePhotos;
const denied=new Set<string>();
const movie=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypisom0000000000000000'),Buffer.alloc(100)]);
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-live-'));db=openDatabase(path.join(root,'library.db'));denied.clear();live=new LivePhotos(db,id=>{if(denied.has(id))throw Error('无权访问');});});
afterEach(async()=>{db.close();await rm(root,{recursive:true,force:true,maxRetries:5});});
async function media(name:string,data:Buffer|string,kind='photo',duration=3){const file=path.join(root,name),id=randomUUID();const pairId=createHash('md5').update(path.basename(name,path.extname(name)).toLowerCase()).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/u,'$1-$2-$3-$4-$5');if(kind==='photo'&&['photo','static-photo'].includes(String(data)))data=String(data)+' content.identifier '+pairId;else if(kind==='video'&&data===movie)data=Buffer.concat([movie,Buffer.from(' content.identifier '+pairId)]);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,data);const info=await stat(file);db.prepare('INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,?,?,?,?)').run(id,file,name,kind,info.size,info.mtimeMs,id);db.prepare('INSERT INTO media_details(media_id,metadata_json) VALUES(?,?)').run(id,JSON.stringify(kind==='video'?{duration}:{}));return {id,file};}
it('pairs an Apple MOV only after matching the content identifier and returns the original static file unchanged',async()=>{
 const photo=await media('IMG_0001.HEIC','static-photo'),video=await media('IMG_0001.MOV',movie,'video');
 expect(await live.read(photo.id)).toEqual({absolutePath:video.file,offset:0,length:(await stat(video.file)).size,videoId:video.id});
 expect((await readdir(root)).sort()).toEqual(['IMG_0001.HEIC','IMG_0001.MOV','library.db','library.db-shm','library.db-wal'].sort());
});
it('reads Android MicroVideoOffset as a byte slice without extracting plaintext files',async()=>{
 const header=Buffer.from(`<x:xmpmeta GCamera:MicroVideoOffset="${movie.length}"/>`),photo=await media('motion.jpg',Buffer.concat([header,movie]));
 expect(await live.read(photo.id)).toEqual({absolutePath:photo.file,offset:header.length,length:movie.length});
});
const tag=(id='1700000000123456ab8900000000')=>Buffer.from('vivo'+JSON.stringify({'com.android.camera.livephoto':id,version:2104})+'\0cameralbum!');
it('detects an exported Android JPG/MP4 pair beyond the 2 MiB header and updates an existing gallery',async()=>{
 const photo=await media('IMG_20000101_000000.JPG',Buffer.concat([Buffer.alloc(2*1024*1024+4),tag()]));
 const clip=await media('IMG_20000101_000000.MP4',Buffer.concat([movie,tag(),Buffer.alloc(1600)]),'video',1.93);
 expect(await live.read(photo.id)).toMatchObject({videoId:clip.id,absolutePath:clip.file,offset:0});
 expect(searchMedia(db,'',{liveOnly:true}).map(row=>row.id)).toEqual([photo.id]);
 expect(searchPlaybackIds(db,'',{})).toEqual([photo.id]);
 expect(searchMedia(db,'',{collapseLive:true,kind:'video'}).map(row=>row.id)).toEqual([clip.id]);
 denied.add(clip.id);await expect(live.read(photo.id)).rejects.toThrow('无权访问');
});
it('recognizes either half during incremental scans and invalidates a replaced sidecar',async()=>{
 const photo=await media('动态.jpeg',tag()),clip=await media('动态.mp4',Buffer.concat([movie,tag()]),'video');
 for(const files of [[photo.file],[clip.file],[photo.file,clip.file]]){
  db.exec('DELETE FROM live_photo_cache');
  await indexAndroidLivePairs(db,files,files.length===1,()=>true);
  expect(searchPlaybackIds(db,'',{})).toEqual([photo.id]);
 }
 await writeFile(clip.file,Buffer.concat([movie,tag('1700000000123456ab8900000001')]));
 db.prepare("UPDATE media SET fingerprint='new',modified_at_ms=? WHERE id=?").run((await stat(clip.file)).mtimeMs,clip.id);
 await indexAndroidLivePairs(db,[clip.file],true,()=>true);
 expect(await live.read(photo.id)).toBeNull();
 expect(searchPlaybackIds(db,'',{})).toHaveLength(2);
});
it('keeps independent files for missing, conflicting, generic or ambiguous Android identifiers',async()=>{
 const generic=Buffer.from('application/livePhoto-meta');
 for(const [i,tail] of [generic,tag('1'),tag('0000000000000000000000000000'),tag('1700000000123456ab8900000001'),Buffer.concat([tag(),tag('1700000000123456ab8900000001')])].entries()){
  const photo=await media(i+'.jpg',tag());await media(i+'.mp4',Buffer.concat([movie,tail]),'video');
  expect(await live.read(photo.id)).toBeNull();
 }
 const photo=await media('same.jpg',tag());
 await media('other.mp4',Buffer.concat([movie,tag()]),'video');
 await media('nested/same.mp4',Buffer.concat([movie,tag()]),'video');
 expect(await live.read(photo.id)).toBeNull();
 await media('same.jpeg',tag());await media('same.mp4',Buffer.concat([movie,tag()]),'video');
 expect(await live.read(photo.id)).toBeNull();
 expect(searchMedia(db,'',{liveOnly:true})).toHaveLength(0);
});
it('reads Android container motion length regardless of attribute order or namespaces',async()=>{
 for(const attrs of [`Item:Semantic="MotionPhoto" Item:Length="${movie.length}"`,`Item:Length="${movie.length}" Item:Semantic="MotionPhoto"`]){const header=Buffer.from(`<Container:Item ${attrs}/>`),photo=await media(randomUUID()+'.jpg',Buffer.concat([header,movie]));expect(await live.read(photo.id)).toMatchObject({offset:header.length,length:movie.length});}
});
it('supports Samsung MotionPhoto_Data while rejecting corrupt offset metadata',async()=>{
 const header=Buffer.from('MotionPhoto_Data'),photo=await media('samsung.jpg',Buffer.concat([header,movie]));expect(await live.read(photo.id)).toMatchObject({offset:header.length,length:movie.length});
 const invalid=await media('invalid.jpg','MicroVideoOffset="999999" no MP4');expect(await live.read(invalid.id)).toBeNull();
});
it('rejects long, ambiguous and nested-directory same-name videos',async()=>{
 const photo=await media('ordinary.jpg','static');await media('nested/ordinary.mov',movie,'video');await media('ordinary.mp4',movie,'video',120);expect(await live.read(photo.id)).toBeNull();
 await media('ordinary.mov',movie,'video');db.prepare("UPDATE media_details SET metadata_json='{\"duration\":3}' WHERE media_id IN(SELECT id FROM media WHERE file_name='ordinary.mp4')").run();expect(await live.read(photo.id)).toBeNull();
});
it('matches a unique shared content identifier after renaming but refuses ambiguous references',async()=>{
 const identifier=randomUUID(),photo=await media('renamed.heic','content.identifier '+identifier),video=await media('other.mov',Buffer.concat([movie,Buffer.from('content.identifier '+identifier)]),'video');expect(await live.read(photo.id)).toMatchObject({videoId:video.id});await media('another.mov',Buffer.concat([movie,Buffer.from('content.identifier '+identifier)]),'video');expect(await live.read(photo.id)).toBeNull();
});
it('coalesces reads and invalidates index-dependent pairings without rescanning',async()=>{
 const photo=await media('pair.jpg','photo'),spy=vi.spyOn(live as any,'detect');expect(await Promise.all([live.read(photo.id),live.read(photo.id)])).toEqual([null,null]);expect(spy).toHaveBeenCalledTimes(1);expect(await live.read(photo.id)).toBeNull();expect(spy).toHaveBeenCalledTimes(1);const video=await media('pair.mp4',movie,'video');expect(await live.read(photo.id)).toMatchObject({videoId:video.id});expect(spy).toHaveBeenCalledTimes(2);
});
it('reauthorizes the companion on every read including cache hits',async()=>{
 const photo=await media('private.jpg','photo'),video=await media('private.mov',movie,'video');expect(await live.read(photo.id)).toBeTruthy();denied.add(video.id);await expect(live.read(photo.id)).rejects.toThrow('无权访问');denied.clear();denied.add(photo.id);await expect(live.read(photo.id)).rejects.toThrow('无权访问');
});
it('reuses recognized embedded and renamed Live Photos for indexed filtering without invalidating library views',async()=>{
 const embedded=await media('embedded.jpg',Buffer.concat([Buffer.from(`MicroVideoOffset="${movie.length}"`),movie]));
 const identifier=randomUUID(),renamed=await media('renamed.jpg','content.identifier '+identifier),clip=await media('different.mov',Buffer.concat([movie,Buffer.from('content.identifier '+identifier)]),'video');
 const before=queryRevision(db);expect(await live.read(embedded.id)).toBeTruthy();expect(await live.read(renamed.id)).toMatchObject({videoId:clip.id});expect(queryRevision(db)).toBe(before);
 expect(searchMedia(db,'',{liveOnly:true}).map(row=>row.id).sort()).toEqual([embedded.id,renamed.id].sort());
 db.prepare('UPDATE media SET fingerprint=? WHERE id=?').run('changed',embedded.id);expect(searchMedia(db,'',{liveOnly:true}).map(row=>row.id)).toEqual([renamed.id]);
 db.prepare('UPDATE media SET fingerprint=? WHERE id=?').run('changed-clip',clip.id);expect(searchMedia(db,'',{liveOnly:true})).toEqual([]);
});
it('presents a paired photo and short video as one gallery item and keeps the pair for removal',async()=>{
 const photo=await media('IMG_9000.jpg','photo'),video=await media('IMG_9000.mp4',movie,'video');
 await live.read(photo.id);expect(listMedia(db).map(row=>row.id).sort()).toEqual([photo.id,video.id].sort());
 expect(searchMedia(db,'',{liveOnly:true}).map(row=>row.id)).toEqual([photo.id]);
 const removed=removeMediaFromIndex(db,photo.id);expect(removed?.absolutePath).toBe(photo.file);expect(listMedia(db).map(row=>row.id)).toEqual([video.id]);
});
it('collapses full filmstrip playlists across sort windows for library, album, tag and member readers',async()=>{
 const photo=await media('IMG_9100.jpg','photo'),video=await media('IMG_9100.mov',movie,'video');
 await live.read(photo.id);db.prepare('UPDATE media SET modified_at_ms=? WHERE id=?').run(1,photo.id);db.prepare('UPDATE media SET modified_at_ms=? WHERE id=?').run(100,video.id);
 const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1,?,?)");
 db.transaction(()=>{for(let i=2;i<40;i++)insert.run('filler-'+i,path.join(root,`filler-${i}.jpg`),`filler-${i}.jpg`,i,'fp-'+i);})();
 const options={sortBy:'fileTime' as const,sort:'asc' as const},all=searchMediaIds(db,'',options),expected=all.filter(id=>id!==video.id);
 expect(all.indexOf(video.id)-all.indexOf(photo.id)).toBeGreaterThan(21);expect(searchPlaybackIds(db,'',options)).toEqual(expected);
 const album=createAlbum(db,'live-playlist'),tag=createTag(db,'live-tag');
 for(const id of all){db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,id);db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)').run(id,tag);}
 const service=new LibraryService(db,undefined,{maintenanceOnly:true}),reader=new AccountReader(db,'filmstrip-member');
 try{for(const source of [{scope:'library',query:'',...options},{scope:'album',id:album.id,...options},{scope:'tag',id:tag,...options}]){
  const command={type:'media.playlist',source};expect(await service.handle(command)).toEqual(expected);expect(reader.read(command).value).toEqual(expected);
 }
 expect(listMedia(db,{limit:100})).toHaveLength(all.length);
 }finally{reader.close();service.close();}
});
it('keeps independent videos and pairs whose photo is outside the current filmstrip scope',async()=>{
 const photo=await media('pair.jpg','photo'),video=await media('pair.mov',movie,'video'),longPhoto=await media('long.jpg','photo'),longVideo=await media('long.mp4',movie,'video',120),otherVideo=await media('other.mp4',movie,'video');
 await live.read(photo.id);expect(searchPlaybackIds(db,'',{kind:'video'}).sort()).toEqual([video.id,longVideo.id,otherVideo.id].sort());
 expect(searchPlaybackIds(db,'',{fileNames:['.mov']})).toEqual([video.id]);
 expect(searchPlaybackIds(db,'').sort()).toEqual([photo.id,longPhoto.id,longVideo.id,otherVideo.id].sort());
 db.prepare('INSERT INTO hidden_media(media_id) VALUES(?)').run(photo.id);
 expect(searchPlaybackIds(db,'')).toContain(video.id);
});
it('persists a remove-from-library decision across automatic scans until the folder is manually added again',async()=>{
 const folder=path.join(root,'library'),photoPath=path.join(folder,'keep.jpg');await mkdir(folder);await writeFile(photoPath,'not-a-real-jpeg');
 const libraryRoot=addLibraryRoot(db,folder,'library');
 // The scan reader reports the invalid image, so seed a valid indexed row to
 // exercise the same exclusion boundary used after a successful scan.
 const id=randomUUID(),info=await stat(photoPath);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,photoPath,'keep.jpg',info.size,info.mtimeMs,'fingerprint');
 expect(listMedia(db)).toHaveLength(1);removeMediaFromIndex(db,id);expect(listMedia(db)).toHaveLength(0);
 await scanDirectory(db,folder,{rootId:libraryRoot.id,changedPaths:[photoPath]});expect(listMedia(db)).toHaveLength(0);
 clearMediaExclusions(db,folder);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,photoPath,'keep.jpg',info.size,info.mtimeMs,'fingerprint');expect(listMedia(db)).toHaveLength(1);
});

it('does not join an ordinary same-name photo and short movie or trust legacy pair caches',async()=>{
 const photo=await media('independent.jpg','ordinary still'),video=await media('independent.mov',Buffer.concat([movie,Buffer.from('unrelated clip')]),'video');
 db.prepare('INSERT INTO live_photo_cache(media_id,fingerprint,companion_id,companion_fingerprint) VALUES(?,?,?,?)').run(photo.id,photo.id,video.id,video.id);
 expect(searchMedia(db,'',{liveOnly:true})).toEqual([]);expect(searchPlaybackIds(db,'').sort()).toEqual([photo.id,video.id].sort());expect(searchMedia(db,'',{collapseLive:true})).toHaveLength(2);
 const album=createAlbum(db,'ordinary-only');db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,photo.id);expect(albumMediaIds(db,album.id)).toEqual([photo.id]);
 const service=new LibraryService(db,undefined,{maintenanceOnly:true});try{expect(await service.handle({type:'media.livePhotoBundle',id:photo.id})).toEqual([photo.id]);expect(await service.handle({type:'media.livePhoto',id:photo.id})).toBeNull();}finally{service.close();}
});
it('ignores generic shared UUIDs without Live Photo metadata keys',async()=>{
 const id=randomUUID(),photo=await media('one.jpg','document-id '+id);await media('one.mov',Buffer.concat([movie,Buffer.from('document-id '+id)]),'video');expect(await live.read(photo.id)).toBeNull();
});
it('reads an Apple MakerNote asset identifier with bounded offsets',async()=>{
 const id=randomUUID(),note=Buffer.alloc(28+37);note.write('Apple iOS\0',0,'ascii');note.write('MM',12);note.writeUInt16BE(1,14);note.writeUInt16BE(17,16);note.writeUInt16BE(2,18);note.writeUInt32BE(37,20);note.writeUInt32BE(28,24);note.write(id,28,'ascii');
 const photo=await media('apple.heic',note),video=await media('renamed.mov',Buffer.concat([movie,Buffer.from('com.apple.quicktime.content.identifier '+id)]),'video');expect(await live.read(photo.id)).toMatchObject({videoId:video.id});
});

it('refreshes warmed owner/member filmstrips and Live Photo counts after reliable detection without a library revision',async()=>{
 const photo=await media('warmed.jpg','photo'),video=await media('warmed.mov',movie,'video'),service=new LibraryService(db,undefined,{maintenanceOnly:true}),reader=new AccountReader(db,'member-pair-test'),command={type:'media.playlist',source:{scope:'library',query:''}},before=queryRevision(db);
 try{
  expect(await service.handle(command)).toHaveLength(2);expect(reader.read(command).value).toHaveLength(2);expect((await service.handle({type:'media.filteredStats',query:'',liveOnly:true}) as any).total).toBe(0);
  expect(await service.handle({type:'media.livePhoto',id:photo.id})).toMatchObject({videoId:video.id});
  expect(await service.handle(command)).toEqual([photo.id]);expect(reader.read(command).value).toEqual([photo.id]);expect((await service.handle({type:'media.filteredStats',query:'',liveOnly:true}) as any).total).toBe(1);expect(queryRevision(db)).toBe(before);
  const album=createAlbum(db,'verified-only');db.prepare('INSERT INTO album_media(album_id,media_id) VALUES(?,?)').run(album.id,photo.id);expect(albumMediaIds(db,album.id).sort()).toEqual([photo.id,video.id].sort());
 }finally{reader.close();service.close();}
});

it('finds indexed pairs beyond the header probe limit and refuses duplicate identifiers',async()=>{
 const identifier=randomUUID(),photo=await media('many.jpg','content.identifier '+identifier);
 const add=async(name:string,key:string)=>{
  const video=await media(name,Buffer.from('content.identifier '+key),'video');
  db.prepare('UPDATE media_details SET metadata_json=? WHERE media_id=?').run(JSON.stringify({duration:2,livePhotoIdentifier:key}),video.id);
  return video;
 };
 for(let i=0;i<105;i++)await add('a-'+i+'.mov',randomUUID());
 const match=await add('z.mov',identifier);
 expect((await live.read(photo.id))?.videoId).toBe(match.id);
 await add('z-copy.mov',identifier);live.clear();
 expect(await live.read(photo.id)).toBeNull();
});
