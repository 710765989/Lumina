import {it,expect} from 'vitest';
import {mkdtemp,mkdir,writeFile,readFile,stat,rm} from 'node:fs/promises';
import path from 'node:path';
import {openDatabase,closeDatabase,addLibraryRoot} from '@lumina/storage';
import {RecycleBin} from '../packages/core/src/recycle-bin.js';

it.runIf(Boolean(process.env.LUMINA_TRASH_MOVE_BENCHMARK))('compares isolated checksum and same-volume identity moves',async()=>{
 const qa=path.resolve(process.env.LUMINA_TEST_TEMP??'tmp/qa');await mkdir(qa,{recursive:true});const root=await mkdtemp(path.join(qa,'trash-move-benchmark-'));
 const count=32,bytes=Buffer.alloc(4*1024*1024,57);
 async function measure(verifyContent:boolean){
  const directory=path.join(root,verifyContent?'checksum':'identity');await mkdir(directory);
  const db=openDatabase(path.join(directory,'test.db')),bin=new RecycleBin(db);addLibraryRoot(db,directory,'隔离测试');
  try{
   const ids:string[]=[];for(let n=0;n<count;n++){const id=String(n),file=path.join(directory,id+'.jpg');await writeFile(file,bytes);const info=await stat(file);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?)").run(id,file,id+'.jpg',info.size,info.mtimeMs,id);ids.push(id);}
   const began=performance.now();for(const id of ids)await bin.put(id,undefined,verifyContent);const milliseconds=performance.now()-began;
   expect(bin.stats().total).toBe(count);
   for(const row of db.prepare('SELECT stored_path AS file FROM trash_entries').all() as {file:string}[])expect((await readFile(row.file)).equals(bytes)).toBe(true);
   expect(db.pragma('foreign_key_check')).toEqual([]);return milliseconds;
  }finally{closeDatabase(db);}
 }
 try{const checksumMs=await measure(true),identityMs=await measure(false),report={synthetic:true,files:count,fileBytes:bytes.length,checksumMs,identityMs,speedup:checksumMs/identityMs,checksumContentReadBytes:count*bytes.length,identityContentReadBytes:0,note:'File-backed synthetic databases and local same-volume files. No user library or Windows Explorer measurements; filesystem and antivirus overhead still apply.'};await writeFile(path.resolve(process.env.LUMINA_TRASH_MOVE_BENCHMARK!),JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
 finally{await rm(root,{recursive:true,force:true,maxRetries:4});}
},120000);

