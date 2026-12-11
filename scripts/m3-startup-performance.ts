import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {openDatabase,closeDatabase,createAlbum,createTag,refreshMediaStats} from '@lumina/storage';
import {LibraryService} from '@lumina/core';
async function main(){
const workspace=path.resolve(process.env.LUMINA_QA_ROOT??'tmp'),count=Number(process.env.LUMINA_BENCH_COUNT??40000),output=path.resolve(process.env.LUMINA_BENCH_OUTPUT??'build-staging/m3-startup-performance.json');await mkdir(workspace,{recursive:true});const root=await mkdtemp(path.join(workspace,'startup-index-')),file=path.join(root,'index.db');let db=openDatabase(file);
const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',100000,?,?)"),tagIds=Array.from({length:60},(_,i)=>createTag(db,'tag-'+i));
db.transaction(()=>{const tag=db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)');for(let i=0;i<count;i++){const id='m'+i;insert.run(id,path.join(root,'photos',id+'.jpg'),id+'.jpg',1700000000000+i,id);tag.run(id,tagIds[i%60]);tag.run(id,tagIds[(i+3)%60]);}})();
for(let i=0;i<30;i++){const album=createAlbum(db,'smart-'+i);db.prepare('INSERT INTO smart_albums(album_id,rule_json) VALUES(?,?)').run(album.id,JSON.stringify({relation:'AND',tags:[tagIds[i]],notTags:[],excludedMediaIds:[]}));}
if(process.env.LUMINA_BENCH_HIDDEN){const album=(db.prepare('SELECT album_id AS id FROM smart_albums LIMIT 1').get() as {id:string}).id;db.prepare('INSERT INTO album_privacy(album_id,hidden) VALUES(?,1)').run(album);}
refreshMediaStats(db);closeDatabase(db);const timings:any[]=[];function measure<T>(name:string,action:()=>T){const started=performance.now(),result=action();timings.push({name,ms:Math.round((performance.now()-started)*10)/10});console.log(JSON.stringify(timings.at(-1)));return result;}
db=measure('reopenDatabase',()=>openDatabase(file));const service=new LibraryService(db,undefined,{maintenanceOnly:true});
try{for(const command of [{type:'roots.list'},{type:'media.list',limit:200},{type:'media.timeline',query:''},{type:'media.filteredStats',query:''},{type:'albums.list'},{type:'tags.list'},{type:'trash.expired',protectedIds:[]}] as const){const began=performance.now();const result=await service.handle(command);timings.push({name:command.type,ms:Math.round((performance.now()-began)*10)/10,size:Array.isArray(result)?result.length:undefined});console.log(JSON.stringify(timings.at(-1)));}db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('task-only','thumbnail','running',100)").run();for(const type of ['media.timeline','media.filteredStats','albums.list','tags.list']){db.prepare("UPDATE tasks SET processed=processed+1 WHERE id='task-only'").run();const began=performance.now();await service.handle({type,...(type.startsWith('media.')?{query:''}:{})});timings.push({name:type+'-taskRefresh',ms:Math.round((performance.now()-began)*100)/100});console.log(JSON.stringify(timings.at(-1)));}await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify({syntheticRecords:count,smartAlbums:30,tagAssignments:count*2,timings,scope:'Synthetic index query benchmark; no real user files or database'},null,2));}finally{service.close();closeDatabase(db);}

}
void main().catch(error=>{console.error(error);process.exitCode=1;});
