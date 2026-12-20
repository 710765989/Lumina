import {it,expect,vi} from 'vitest';
import {mkdtemp,writeFile,rm,stat,link} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {openDatabase,closeDatabase,listMedia} from '@lumina/storage';
import {scanDirectory} from './index.js';
import * as geography from './geography.js';

it.runIf(process.platform==='win32')('keeps one media identity when the same Windows file is rescanned with different path spelling',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-path-identity-')),db=openDatabase(':memory:');
 const mock=vi.spyOn(geography,'extractMetadata').mockResolvedValue({width:40,height:30,format:'jpeg'} as any);
 try{
  const file=path.join(root,'Photo.jpg');await writeFile(file,'fixture');
  const aliases=[file,file.replace('Photo.jpg','photo.jpg'),file.replaceAll('\\','/'),'\\\\?\\'+file];
  const identity=await stat(file);for(const alias of aliases){const current=await stat(alias);expect(current.ino).toBe(identity.ino);expect(current.dev).toBe(identity.dev);await scanDirectory(db,root,{retryFiles:[alias]});}
  const rows=listMedia(db);console.log(JSON.stringify({onePhysicalFile:true,indexedRows:rows.length,ids:rows.map(row=>row.id),paths:rows.map(row=>row.absolutePath)}));
  expect(rows).toHaveLength(1);
 }finally{mock.mockRestore();closeDatabase(db);await rm(root,{recursive:true,force:true,maxRetries:5});}
});
it.runIf(process.platform==='win32')('rechecks buffered and concurrent scans without collapsing independent hard-link paths',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-path-batches-')),db=openDatabase(':memory:');
 const mock=vi.spyOn(geography,'extractMetadata').mockResolvedValue({width:40,height:30,format:'jpeg'} as any);
 try{
  const file=path.join(root,'Photo.jpg');await writeFile(file,'fixture');const aliases=[file,file.replace('Photo.jpg','photo.jpg'),file.replaceAll('\\','/'),'\\\\?\\'+file];
  await Promise.all([scanDirectory(db,root,{retryFiles:aliases}),scanDirectory(db,path.dirname(root),{retryFiles:[aliases[2]!]})]);expect(listMedia(db)).toHaveLength(1);
  const independent=path.join(root,'Other.jpg');await link(file,independent);await scanDirectory(db,root,{retryFiles:[independent]});expect(listMedia(db)).toHaveLength(2);
 }finally{mock.mockRestore();closeDatabase(db);await rm(root,{recursive:true,force:true,maxRetries:5});}
});
