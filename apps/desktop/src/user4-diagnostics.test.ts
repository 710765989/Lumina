import {it,expect,afterEach,vi} from 'vitest';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';
import {User4Diagnostics} from './user4-diagnostics.js';
let root:string|undefined,logger:User4Diagnostics|undefined;
afterEach(async()=>{vi.useRealTimers();vi.restoreAllMocks();await logger?.close();if(root)await rm(root,{recursive:true,force:true});root=undefined;logger=undefined;});
it('rejects other-account events and extra sensitive fields before creating a diagnostic file',async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-user4-diagnostic-'));const file=path.join(root,'user4.log');logger=new User4Diagnostics(file,'test');const event={account:'user4',trace:randomUUID(),command:'media.thumbnail',phase:'command',state:'start',elapsedMs:0};logger.accept({...event,account:'someone-else'});logger.accept({...event,path:'C:/private/a.jpg'});await logger.flush();await expect(stat(file)).rejects.toMatchObject({code:'ENOENT'});
 logger.accept(event);logger.accept({...event,state:'done',elapsedMs:25,cached:true});await logger.flush();const text=await readFile(file,'utf8');expect(text).not.toMatch(/someone-else|private|path/);expect(text.trim().split('\n')).toHaveLength(2);
});
it('records a waiting phase from the main process when a core command stalls',async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-user4-diagnostic-'));logger=new User4Diagnostics(path.join(root,'user4.log'),'test');vi.useFakeTimers({toFake:['setTimeout','setInterval','clearTimeout','clearInterval']});let now=0;vi.spyOn(performance,'now').mockImplementation(()=>now);const event={account:'user4',trace:randomUUID(),command:'albums.list',phase:'command',state:'start',elapsedMs:0};logger.accept(event);logger.accept({...event,phase:'album-cover'});now=2100;await vi.advanceTimersByTimeAsync(2100);logger.accept({...event,state:'done',elapsedMs:2100});await logger.flush();const rows=(await readFile(logger.file,'utf8')).trim().split('\n').map(line=>JSON.parse(line));expect(rows.some(row=>row.phase==='album-cover'&&row.state==='waiting'&&row.elapsedMs>=2000)).toBe(true);
});
it('does not create a file for non-target main commands or store values and errors',async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-user4-diagnostic-'));logger=new User4Diagnostics(path.join(root,'user4.log'),'test');expect(await logger.measure(false,'albums.list',async()=>({name:'private album'}))).toEqual({name:'private album'});await logger.flush();await expect(stat(logger.file)).rejects.toMatchObject({code:'ENOENT'});await expect(logger.measure(true,'media.thumbnail',async()=>{throw Error('private path and credentials');})).rejects.toThrow('private');await logger.flush();expect(await readFile(logger.file,'utf8')).not.toMatch(/private|credentials/);
});
