import {it,expect,vi} from 'vitest';
import {mkdtemp,mkdir,writeFile,stat,utimes,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
const sharp=createRequire(new URL('../packages/core/package.json',import.meta.url))('sharp') as typeof import('../packages/core/node_modules/sharp');
import * as storage from '@lumina/storage';
import {scanDirectory} from '../packages/core/src/index.js';

it.runIf(Boolean(process.env.LUMINA_SCAN_BATCH_BENCHMARK))('measures fresh, unchanged and updated scans with unrelated search rows',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-scan-batch-benchmark-')),count=600,indexed=20000,bytes=await sharp({create:{width:96,height:72,channels:3,background:'blue'}}).jpeg().toBuffer();
 async function measure(legacy:boolean){
  const directory=path.join(root,legacy?'legacy':'indexed'),media=path.join(directory,'media');await mkdir(media,{recursive:true});const db=storage.openDatabase(path.join(directory,'test.db'));
  let mock:ReturnType<typeof vi.spyOn>|undefined;
  try{
   const managed=storage.addLibraryRoot(db,media,'隔离图库');storage.saveDirectoryConfiguration(db,managed.id,{autoAlbums:true,hierarchy:true,rules:[{relativePath:'',name:'目录标签'}]});
   db.transaction(()=>{const add=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1,1,?)"),fts=db.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)');for(let i=0;i<indexed;i++){const id='virtual-'+i,file=path.join(directory,id+'.jpg');add.run(id,file,id+'.jpg',id);fts.run(id,file);}})();
   for(let i=0;i<count;i++)await writeFile(path.join(media,i+'.jpg'),bytes);
   if(legacy){db.exec('DROP INDEX idx_media_details_identity');mock=vi.spyOn(storage,'syncMediaSearchIndex').mockImplementation((connection,record)=>{connection.prepare('DELETE FROM media_fts WHERE media_id=?').run(record.id);connection.prepare('INSERT INTO media_fts(media_id,searchable) VALUES(?,?)').run(record.id,`${record.absolutePath} ${record.kind}`);});}
   const began=performance.now(),fresh=await scanDirectory(db,media,{rootId:managed.id}),freshMs=performance.now()-began;
   const unchangedStart=performance.now(),unchanged=await scanDirectory(db,media,{rootId:managed.id}),unchangedMs=performance.now()-unchangedStart;
   for(let i=0;i<count;i++){const file=path.join(media,i+'.jpg'),info=await stat(file);await utimes(file,new Date(),new Date(info.mtimeMs+5000));}
   const updateStart=performance.now(),updated=await scanDirectory(db,media,{rootId:managed.id}),updatedMs=performance.now()-updateStart;
   for(const result of [fresh,unchanged,updated]){expect(result.task.status).toBe('completed');expect(result.media).toHaveLength(count);}
   expect(db.prepare('SELECT COUNT(*) AS n FROM media_fts').get()).toEqual({n:indexed+count});expect(db.pragma('foreign_key_check')).toEqual([]);
   return {freshMs,unchangedMs,updatedMs};
  }finally{mock?.mockRestore();storage.closeDatabase(db);}
 }
 try{const legacy=await measure(true),optimized=await measure(false),report={synthetic:true,count,indexed,legacy,optimized,speedup:{fresh:legacy.freshMs/optimized.freshMs,unchanged:legacy.unchangedMs/optimized.unchangedMs,updated:legacy.updatedMs/optimized.updatedMs},note:'Real JPEGs and file-backed test databases. Legacy comparison emulates the former per-item FTS delete and missing file-identity index; other improvements are shared. No user library, UI or storage hardware equivalence.'};await writeFile(process.env.LUMINA_SCAN_BATCH_BENCHMARK!,JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
 finally{await rm(root,{recursive:true,force:true,maxRetries:4});}
},180000);

