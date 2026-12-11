import {it,expect,afterEach} from 'vitest';
import path from 'node:path';
import {createRequire} from 'node:module';
import {deriveKey,secretHash,verifySecret,validKdf} from './secure-kdf.js';
const require=createRequire(import.meta.url),{argon2id}=require('hash-wasm'),previous=process.env.LUMINA_KDF_WORKER;
afterEach(()=>{if(previous===undefined)delete process.env.LUMINA_KDF_WORKER;else process.env.LUMINA_KDF_WORKER=previous;});
it('matches published upstream Argon2id vectors with the pinned implementation',async()=>{
 // Upstream v4.12.0 test/argon2.test.ts, Argon2id vectors.
 expect(await argon2id({password:'a',salt:'abcdefgh',parallelism:1,iterations:2,memorySize:16,hashLength:16,outputType:'hex'})).toBe('f94aa50873d67fdd589d6774b87c0634');
 expect(await argon2id({password:'text demo',salt:'123456789',parallelism:2,iterations:1,memorySize:64,hashLength:32,outputType:'hex'})).toBe('b3f9d902f65bd329cf0810c78b19c746b6f46fbb8243647a8942ab83b6850d47');
});
it('runs the production 64MiB derivation in a worker and validates immutable parameters',async()=>{
 process.env.LUMINA_KDF_WORKER=path.resolve('apps/desktop/dist/secure-kdf-worker.cjs');const salt=Buffer.alloc(16,7),password='test-worker-password';let ticks=0;const timer=setInterval(()=>ticks++,5);
 try{const result=await deriveKey(password,salt),direct=await argon2id({password,salt,parallelism:1,iterations:3,memorySize:65536,hashLength:32,outputType:'binary'});expect(result.equals(Buffer.from(direct))).toBe(true);expect(ticks).toBeGreaterThan(1);const hash=await secretHash(password);expect(validKdf(hash)).toBe(true);expect(await verifySecret(password,hash)).toBe(true);expect(await verifySecret('wrong',hash)).toBe(false);await expect(verifySecret(password,{...hash,memorySize:1048576} as any)).rejects.toThrow('格式无效');}finally{clearInterval(timer);}
},20000);
