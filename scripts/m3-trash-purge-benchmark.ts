import {mkdtemp,mkdir,writeFile,stat,rm} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {openDatabase,closeDatabase} from '@lumina/storage';
import {RecycleBin} from '../packages/core/src/recycle-bin.js';
export async function runTrashPurgeBenchmark(output?:string){
const qa=path.resolve(process.env.LUMINA_TEST_TEMP??'tmp/qa');await mkdir(qa,{recursive:true});const temp=await mkdtemp(path.join(qa,'trash-purge-benchmark-'));
const items=120,indexed=20000,bytes=Buffer.alloc(256*1024,49);
async function measure(batched:boolean){
 const directory=path.join(temp,batched?'batched':'individual');await mkdir(directory);const db=openDatabase(':memory:'),bin=new RecycleBin(db),ids:string[]=[];
 try{
  const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)"),fts=db.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)');
  db.transaction(()=>{for(let n=0;n<indexed;n++){const id='indexed-'+n,file=path.join(directory,id+'.jpg');insert.run(id,file,id+'.jpg',1,1,id);fts.run(id,file);}})();
  for(let n=0;n<items;n++){const id='real-'+n,file=path.join(directory,id+'.jpg');await writeFile(file,bytes);const info=await stat(file);insert.run(id,file,id+'.jpg',info.size,info.mtimeMs,id);fts.run(id,file);await bin.put(id,undefined,true);ids.push(id);}
  // Comparison emulates the former per-file hash + per-file FTS traversal.
  // Both cases use the new FK indexes, so this does not credit their benefit.
  if(!batched){const rows=db.prepare('SELECT media_id AS id,snapshot_json AS snapshot FROM trash_entries').all() as {id:string;snapshot:string}[];db.transaction(()=>{for(const row of rows){const snapshot=JSON.parse(row.snapshot);delete snapshot.storedStamp;db.prepare('UPDATE trash_entries SET snapshot_json=? WHERE media_id=?').run(JSON.stringify(snapshot),row.id);}})();}
  const began=performance.now();if(batched){const results=await bin.batch(ids,id=>bin.purge(id,'permanent'));assert(results.every(row=>row.ok));}else for(const id of ids)await bin.purge(id,'permanent');
  const milliseconds=performance.now()-began;assert.equal((db.prepare('SELECT COUNT(*) AS n FROM media_fts').get() as {n:number}).n,indexed);assert.equal((db.prepare('SELECT COUNT(*) AS n FROM trash_entries').get() as {n:number}).n,0);return milliseconds;
 }finally{closeDatabase(db);}
}
try{const individualMs=await measure(false),batchedMs=await measure(true);const report={synthetic:true,files:items,fileBytes:bytes.length,indexedRows:indexed,individualMs,batchedMs,speedup:individualMs/batchedMs,note:'In-memory synthetic database, local workspace files. Comparison emulates per-file SHA256 and FTS cleanup; it is not a measurement of the user library or Windows Explorer.'};console.log(JSON.stringify(report));if(output)await writeFile(path.resolve(output),JSON.stringify(report,null,2));}finally{await rm(temp,{recursive:true,force:true,maxRetries:4});}

}

