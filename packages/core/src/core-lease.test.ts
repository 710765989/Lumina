import {it,expect,beforeEach,afterEach} from 'vitest';
import {mkdtemp,mkdir,writeFile,readFile,rm,utimes} from 'node:fs/promises';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {acquireCoreLease} from './core-lease.js';
import {coreProcessStamps} from './core-process.js';
let root:string,file:string,release:(()=>void)|undefined;
const inspect=()=>new Map([[process.pid,{identity:'windows:200',startedAtMs:Date.now()-10000}]]);
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-core-lease-'));file=path.join(root,'.lumina-core-lock','owner.json');});
afterEach(async()=>{release?.();release=undefined;await rm(root,{recursive:true,force:true,maxRetries:5});});
async function seed(owner:{pid:number;token:string;identity?:string},old=false){await mkdir(path.dirname(file));await writeFile(file,JSON.stringify(owner));if(old)await utimes(file,new Date(0),new Date(0));}
it('recovers a legacy lock whose PID was reused after the owner file was written',async()=>{
 await seed({pid:process.pid,token:'old'},true);release=acquireCoreLease(path.join(root,'library.db'),inspect);expect(JSON.parse(await readFile(file,'utf8'))).toMatchObject({pid:process.pid,identity:'windows:200'});
});
it('recovers a reused PID with a different birth identity without touching that process',async()=>{
 await seed({pid:process.pid,token:'old',identity:'windows:100'});release=acquireCoreLease(path.join(root,'library.db'),inspect);expect(()=>process.kill(process.pid,0)).not.toThrow();expect(JSON.parse(await readFile(file,'utf8')).token).not.toBe('old');
});
it('preserves both genuine modern and legacy living owners',async()=>{
 await seed({pid:process.pid,token:'live',identity:'windows:200'});expect(()=>acquireCoreLease(path.join(root,'library.db'),inspect)).toThrow('其他 Lumina');await writeFile(file,JSON.stringify({pid:process.pid,token:'legacy'}));expect(()=>acquireCoreLease(path.join(root,'library.db'),inspect)).toThrow('其他 Lumina');
});
it('fails closed if a living PID cannot be inspected',async()=>{
 await seed({pid:process.pid,token:'unknown',identity:'windows:100'},true);expect(()=>acquireCoreLease(path.join(root,'library.db'),()=>new Map())).toThrow('其他 Lumina');expect(JSON.parse(await readFile(file,'utf8')).token).toBe('unknown');
});
it('preserves unknown files in stale directories',async()=>{
 await seed({pid:process.pid,token:'old',identity:'windows:100'});await writeFile(path.join(path.dirname(file),'unknown'),'keep');expect(()=>acquireCoreLease(path.join(root,'library.db'),inspect)).toThrow('未知文件');expect(await readFile(path.join(path.dirname(file),'unknown'),'utf8')).toBe('keep');
});
it('refuses recovery when ownership changes during the identity probe',async()=>{
 await seed({pid:process.pid,token:'old',identity:'windows:100'});const changed=()=>{writeFileSync(file,JSON.stringify({pid:process.pid,token:'new-owner',identity:'windows:200'}));return inspect();};expect(()=>acquireCoreLease(path.join(root,'library.db'),changed)).toThrow('锁已变化');expect(JSON.parse(await readFile(file,'utf8')).token).toBe('new-owner');
});
it.runIf(process.platform==='win32')('reads the real Windows birth identity without depending on an executable name',()=>{
 const stamp=coreProcessStamps([process.pid]).get(process.pid);expect(stamp?.identity).toMatch(/^windows:\d+$/u);expect(stamp?.startedAtMs).toBeGreaterThan(0);expect(stamp?.startedAtMs).toBeLessThanOrEqual(Date.now());
});
