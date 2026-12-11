import {it,expect,afterEach} from 'vitest';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {encryptFile,decryptFile,readEncryptedRange,verifyEncryptedFile,seal,unseal} from './vault-crypto.js';
let root:string;afterEach(async()=>{if(root)await rm(root,{recursive:true,force:true});});
async function setup(){root=await mkdtemp(path.join(os.tmpdir(),'lumina-vault-crypto-'));return {source:path.join(root,'source.bin'),encrypted:path.join(root,'encrypted.bin'),restored:path.join(root,'restored.bin'),key:randomBytes(32),id:randomUUID()};}
it('authenticates chunk boundaries and supports video range seeks without decoding the whole file',async()=>{
 const {source,encrypted,restored,key,id}=await setup(),bytes=randomBytes(2*1048576+913);await writeFile(source,bytes);const result=await encryptFile(source,encrypted,key,id,'original');expect((await verifyEncryptedFile(encrypted,key,id,'original')).sha256).toBe(result.sha256);
 for(const [offset,length]of [[0,90],[1048576-25,100],[2097152,913],[bytes.length,1]]){const part=await readEncryptedRange(encrypted,key,id,'original',offset!,length!);expect(part.bytes).toEqual(bytes.subarray(offset!,offset!+length!));expect(part.size).toBe(bytes.length);}
 await decryptFile(encrypted,restored,key,id,'original');expect((await readFile(restored)).equals(bytes)).toBe(true);expect((await readFile(source)).equals(bytes)).toBe(true);expect((await readFile(encrypted)).includes(bytes.subarray(0,128))).toBe(false);
});
it('rejects altered headers, chunk bytes, truncation, wrong keys and swapped file identities',async()=>{
 const {source,encrypted,key,id}=await setup();await writeFile(source,randomBytes(1048600));await encryptFile(source,encrypted,key,id,'original');const original=await readFile(encrypted);
 await expect(readEncryptedRange(encrypted,randomBytes(32),id,'original',0,1)).rejects.toThrow();await expect(readEncryptedRange(encrypted,key,randomUUID(),'original',0,1)).rejects.toThrow();await expect(readEncryptedRange(encrypted,key,id,'thumbnail',0,1)).rejects.toThrow();
 for(const position of [15,original.length-1]){const damaged=Buffer.from(original);damaged[position]=damaged[position]!^1;await writeFile(encrypted,damaged);await expect(verifyEncryptedFile(encrypted,key,id,'original')).rejects.toThrow();}
 await writeFile(encrypted,original.subarray(0,-1));await expect(readEncryptedRange(encrypted,key,id,'original',0,1)).rejects.toThrow();
});
it('handles empty files and cancellation while preserving originals and existing destinations',async()=>{
 const {source,encrypted,restored,key,id}=await setup();await writeFile(source,'');await encryptFile(source,encrypted,key,id,'original');await decryptFile(encrypted,restored,key,id,'original');expect((await readFile(restored)).length).toBe(0);await expect(decryptFile(encrypted,restored,key,id,'original')).rejects.toThrow();
 const other=path.join(root,'cancelled.bin'),abort=new AbortController();abort.abort();await writeFile(source,randomBytes(10));await expect(encryptFile(source,other,key,id,'original',()=>{},abort.signal)).rejects.toThrow();await expect(readFile(other)).rejects.toThrow();expect((await readFile(source)).length).toBe(10);
});
it('binds encrypted metadata and key wrappers to their purpose',()=>{const key=randomBytes(32),data=Buffer.from('name and private metadata'),encoded=seal(key,data,'one');expect(unseal(key,encoded,'one')).toEqual(data);expect(()=>unseal(key,encoded,'two')).toThrow();});

it('cancels verification and restoration between chunks without leaving partial plaintext',async()=>{
 const {source,encrypted,restored,key,id}=await setup();const bytes=randomBytes(3*1048576+7);await writeFile(source,bytes);await encryptFile(source,encrypted,key,id,'original');const abort=new AbortController();
 await expect(decryptFile(encrypted,restored,key,id,'original',()=>abort.abort(),abort.signal)).rejects.toThrow();await expect(readFile(restored)).rejects.toMatchObject({code:'ENOENT'});
 const cancelled=new AbortController();cancelled.abort();await expect(verifyEncryptedFile(encrypted,key,id,'original',cancelled.signal)).rejects.toThrow();
 expect((await verifyEncryptedFile(encrypted,key,id,'original')).sha256).toBe(createHash('sha256').update(bytes).digest('hex'));expect(await readFile(source)).toEqual(bytes);
});
