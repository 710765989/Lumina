import {it,expect,afterEach} from 'vitest';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {acquireCoreLease} from './core-lease.js';
import {startSecurityPipe,connectSecurityPipe} from './security-pipe.js';
let root:string,stop:(()=>Promise<void>)|undefined,release:(()=>void)|undefined;
afterEach(async()=>{await stop?.();stop=undefined;release?.();release=undefined;if(root)await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});});
async function setup(){root=await mkdtemp(path.join(os.tmpdir(),'lumina-rescue-pipe-'));return path.join(root,'library.db');}
it('holds one per-database lease and releases only its own lock',async()=>{const database=await setup();release=acquireCoreLease(database);expect(()=>acquireCoreLease(database)).toThrow('其他 Lumina');release();release=acquireCoreLease(database);expect(()=>acquireCoreLease(database)).toThrow();});
it('fails closed on incomplete or unexpected lock directories',async()=>{const database=await setup();await mkdir(path.join(root,'.lumina-core-lock'));await writeFile(path.join(root,'.lumina-core-lock','unrelated.txt'),'preserve');expect(()=>acquireCoreLease(database)).toThrow();expect(await readFile(path.join(root,'.lumina-core-lock','unrelated.txt'),'utf8')).toBe('preserve');});
it('connects only to a local authenticated rescue endpoint and rejects general media commands',async()=>{const database=await setup();stop=await startSecurityPipe(database,async input=>({operation:(input as any).type}));const result=await connectSecurityPipe(database,{type:'recovery.status'});expect(result).toEqual({connected:true,data:{operation:'recovery.status'}});await expect(connectSecurityPipe(database,{type:'media.list'})).rejects.toThrow('只允许');const endpoint=JSON.parse(await readFile(path.join(root,'security-pipe.json'),'utf8'));await writeFile(path.join(root,'security-pipe.json'),JSON.stringify({...endpoint,socket:'\\\\remote-host\\pipe\\steal'}));await expect(connectSecurityPipe(database,{type:'recovery.accounts',recoveryCode:'test-only-code'})).rejects.toThrow('配置无效');});
