import {mkdir,copyFile,stat,writeFile} from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
const sharp=createRequire(import.meta.url)('../apps/desktop/node_modules/sharp');
import {openDatabase,closeDatabase,addLibraryRoot,syncMediaSearchIndex} from '@lumina/storage';
const userData=path.resolve(process.argv[2]!),qaRoot=path.dirname(userData),root=path.join(qaRoot,'photos'),data=path.join(userData,'data');
if(!userData.startsWith(path.resolve(process.env.LUMINA_QA_ROOT!)+path.sep))throw Error('Fixture must stay inside the QA root');
await mkdir(root,{recursive:true});await mkdir(data,{recursive:true});const file=path.join(root,'Photo.jpg');await sharp({create:{width:320,height:240,channels:3,background:'#365c85'}}).jpeg().toFile(file);const copy=path.join(root,'copy.jpg');await copyFile(file,copy);
const aliases=[file,file.replace('Photo.jpg','photo.jpg'),file.replaceAll('\\','/'),'\\\\?\\'+file],db=openDatabase(path.join(data,'lumina.db'));
try{
 addLibraryRoot(db,root,'Fixture library');
 for(const [index,absolutePath] of [...aliases,copy].entries()){
  const info=await stat(absolutePath),id='media-'+index,fingerprint=createHash('sha256').update(`${absolutePath}\0${info.size}\0${info.mtimeMs}`).digest('hex');
  db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,absolutePath,path.basename(absolutePath),info.size,info.mtimeMs,fingerprint);
  db.prepare('INSERT INTO media_details(media_id,file_identity,metadata_json) VALUES(?,?,?)').run(id,`${info.dev}:${info.ino}`,JSON.stringify({width:320,height:240,format:'jpeg',hdr:false}));
  syncMediaSearchIndex(db,{id,absolutePath,kind:'photo',sizeBytes:info.size,modifiedAtMs:info.mtimeMs,capturedAtMs:null,fingerprint},true);
 }
 db.exec("INSERT INTO tags(id,name) VALUES('tag-a','保留标签A'),('tag-b','保留标签B');INSERT INTO media_tags VALUES('media-0','tag-a'),('media-1','tag-b');INSERT INTO media_tag_paths VALUES('media-0','tag-a','[\"tag-a\"]','user'),('media-1','tag-b','[\"tag-b\"]','user');INSERT INTO albums(id,name,manual_cover_media_id) VALUES('album','合并后保留相册','media-2');INSERT INTO album_media(album_id,media_id) VALUES('album','media-1'),('album','media-2');INSERT INTO tasks(id,kind,status,payload_json) VALUES('obsolete-plan','delete','paused','{\"options\":{\"kind\":\"delete\"},\"context\":{\"keepers\":[{\"keep\":\"media-1\",\"removeIds\":[\"media-0\"]}]}}');INSERT INTO job_items(task_id,media_id) VALUES('obsolete-plan','media-0');");
 db.prepare("INSERT INTO settings(key,value_json) VALUES('organization',?)").run(JSON.stringify({watch:false,syncHidden:false}));
 db.prepare("INSERT INTO settings(key,value_json) VALUES('media_stats',?)").run(JSON.stringify({total:5,photo:5,video:0,totalSizeBytes:5,photoSizeBytes:5,videoSizeBytes:0}));
 db.exec('DROP TABLE media_id_redirects;DELETE FROM schema_migrations;INSERT INTO schema_migrations(version) VALUES(25)');
 await writeFile(path.join(qaRoot,'fixture.json'),JSON.stringify({root,file,copy,aliases,physicalFiles:2,indexedRowsBefore:5},null,2));
}finally{closeDatabase(db);}
