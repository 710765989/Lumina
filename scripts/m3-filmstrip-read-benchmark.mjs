import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {openDatabase,getMediaById,getMediaByIds} from '../packages/storage/dist/index.js';
import {LibraryService} from '../packages/core/dist/service.js';
const require=createRequire(new URL('../packages/storage/package.json',import.meta.url)),Database=require('better-sqlite3');
const base=path.resolve(process.env.LUMINA_QA_ROOT??'tmp');await mkdir(base,{recursive:true});const root=await mkdtemp(path.join(base,'filmstrip-reads-')),file=path.join(root,'library.db');
// Explicit synthetic fixture only. Never operate on an installed library.
const fixture=path.resolve(process.argv[2]);assert(fixture.includes(path.join('tmp','qa')));const input=new Database(fixture,{readonly:true});await input.backup(file);input.close();
const db=openDatabase(file),service=new LibraryService(db,undefined,{maintenanceOnly:true}),source={scope:'library',query:'',sortBy:'fileTime',sort:'desc'};
try{
 const total=db.prepare('SELECT COUNT(*) AS n FROM media').get().n;let at=performance.now();const ids=await service.handle({type:'media.playlist',source});const coldMs=performance.now()-at;
 at=performance.now();for(let i=0;i<20;i++)assert.deepEqual(await service.handle({type:'media.playlist',source}),ids);const warm20Ms=performance.now()-at;
 const window=ids.slice(90,121);at=performance.now();const before=window.map(id=>getMediaById(db,id));const singleQueriesMs=performance.now()-at;
 at=performance.now();const after=getMediaByIds(db,window);const batchMs=performance.now()-at;assert.deepEqual(after,before);
 const result={ok:true,version:'3.2.13',isolated:true,syntheticRecords:total,playlistIds:ids.length,window:window.length,coldPlaylistMs:Math.round(coldMs),warm20PlaylistMs:Math.round(warm20Ms),single31QueriesMs:Math.round(singleQueriesMs),batch31Ms:Math.round(batchMs),sameRecordsAndOrder:true,limits:'Synthetic backend reads only; excludes IPC, thumbnail I/O and browser decoding. Repeated playlist timing includes result equality checks.'};
 await writeFile(path.resolve(process.env.LUMINA_BENCH_OUTPUT??path.join(root,'benchmark.json')),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{service.close();db.close();}
