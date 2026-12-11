import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {encryptFile,readEncryptedRange} from '../packages/core/src/vault-crypto.js';
const root=path.resolve(process.env.LUMINA_QA_ROOT??'tmp');await mkdir(root,{recursive:true});
const test=await mkdtemp(path.join(root,'encrypted-stream-')),source=path.join(test,'source.bin'),sealed=path.join(test,'sealed.lva'),key=randomBytes(32),id=randomUUID(),bytes=randomBytes(16*1024*1024+97),expected=createHash('sha256').update(bytes).digest('hex');
await writeFile(source,bytes);await encryptFile(source,sealed,key,id,'original');bytes.fill(0);
async function read(step:number){const hash=createHash('sha256'),began=performance.now();let calls=0,offset=0;while(offset<16*1024*1024+97){const part=await readEncryptedRange(sealed,key,id,'original',offset,calls===0?1048576:step);hash.update(part.bytes);offset+=part.bytes.length;part.bytes.fill(0);calls++;}assert.equal(hash.digest('hex'),expected);return {ms:Math.round((performance.now()-began)*100)/100,calls};}
const old=[],updated=[];for(let run=0;run<5;run++){if(run%2){updated.push(await read(1048576));old.push(await read(262144));}else{old.push(await read(262144));updated.push(await read(1048576));}}
key.fill(0);const median=(values:{ms:number}[])=>values.map(row=>row.ms).sort((a,b)=>a-b)[2];
const result={ok:true,version:'3.2.13',isolated:true,bytes:16*1024*1024+97,old,updated,oldMedianMs:median(old),updatedMedianMs:median(updated),sameAuthenticatedBytes:true,limits:'Local cached-disk encrypted range reads; excludes IPC, image decoding, password derivation and UI. No encryption parameters or integrity checks changed.'};
await writeFile(path.resolve(process.env.LUMINA_BENCH_OUTPUT??path.join(test,'benchmark.json')),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
