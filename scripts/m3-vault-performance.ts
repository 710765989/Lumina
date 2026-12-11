import {mkdir,mkdtemp,writeFile,stat,readFile} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {openDatabase,createAlbum,setAlbumCover,addMediaToAlbum,createTag,type LuminaDatabase} from '@lumina/storage';
import {LocalSecurity} from '../packages/core/src/local-security.js';
import {Vault} from '../packages/core/src/vault.js';
// Synthetic throughput comparison, not a measurement of the user's files.
// The injected KDF excludes account setup/unlock from file processing timing.
async function main(){
 const base=path.resolve(process.env.LUMINA_QA_ROOT??'tmp');await mkdir(base,{recursive:true});const root=await mkdtemp(path.join(base,'vault-throughput-')),db=openDatabase(path.join(root,'library.db'));
 const security=new LocalSecurity(db,()=>{},()=>true,()=>{}),password='test-performance-password';await security.handle({type:'security.setup',username:'admin',password});let notices=0;
 const derive=async(secret:string,salt:Buffer)=>createHash('sha256').update(salt).update(secret).digest(),vault=new Vault(db,path.join(root,'vault'),security,()=>{notices++;},()=>{},()=>true,async()=>undefined,async()=>{},derive);
 const prepared=await vault.handle({type:'vault.prepare',password});await vault.handle({type:'vault.confirm',recoveryCode:prepared.recoveryCode});
 const count=24,bytes=randomBytes(2*1024*1024),ids:string[]=[];for(let index=0;index<count;index++){const id='photo-'+index,file=path.join(root,id+'.jpg');await writeFile(file,bytes);const info=await stat(file);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,file,id+'.jpg',info.size,info.mtimeMs,id);ids.push(id);}
 const tags=Array.from({length:12},(_,i)=>createTag(db,'tag-'+i));db.transaction(()=>{const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',100,0,?)"),link=db.prepare('INSERT INTO media_tags(media_id,tag_id) VALUES(?,?)');for(let i=0;i<40000;i++){const id='indexed-'+i;insert.run(id,path.join(root,'synthetic',id+'.jpg'),id+'.jpg',id);link.run(id,tags[i%tags.length]);}})();
 for(let index=0;index<30;index++){const album=createAlbum(db,'cover-'+index);addMediaToAlbum(db,album.id,['indexed-'+index]);setAlbumCover(db,album.id,'indexed-'+index);}
 const started=performance.now(),job=await vault.handle({type:'vault.import',mediaIds:ids,confirm:true});
 while(vault.isActive(job.id))await new Promise(resolve=>setTimeout(resolve,5));const ms=performance.now()-started,task=db.prepare('SELECT status,processed,error_message AS error FROM tasks WHERE id=?').get(job.id) as any;if(task.status!=='completed')throw new Error(task.error);
 const output={files:count,totalBytes:count*bytes.length,indexedRecords:40000,manualCovers:30,ms:Math.round(ms),filesPerSecond:Math.round(count/ms*10000)/10,notifications:notices,scope:'Isolated synthetic index and random file bytes; no user data; thumbnail generation and UI excluded'};await writeFile(path.resolve(process.env.LUMINA_BENCH_OUTPUT??'build-staging/vault-benchmark.json'),JSON.stringify(output,null,2));console.log(JSON.stringify(output));vault.close();db.close();
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
