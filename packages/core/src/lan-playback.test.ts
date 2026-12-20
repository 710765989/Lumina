import {it,expect,vi} from 'vitest';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDatabase} from '@lumina/storage';
import {LanPlayback} from './lan-playback.js';
async function fixture(){const root=await mkdtemp(path.join(os.tmpdir(),'lumina-lan-playback-')),db=openDatabase(path.join(root,'library.db')),file=path.join(root,'compatible.mp4');await writeFile(file,'compatible-video');db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('video',?,'video.mp4','video',100,1,'fp')").run(path.join(root,'video.mp4'));return {db,file,close:async()=>{db.close();await rm(root,{recursive:true,force:true,maxRetries:5});}};}
it('shares one preparation between phones and a stale viewer close never pauses a newer viewer',async()=>{
 const t=await fixture();let finish!:(value:{cachePath:string})=>void;const prepare=vi.fn(()=>new Promise<{cachePath:string}>(resolve=>{finish=resolve;})),pause=vi.fn(),playback=new LanPlayback(t.db,{prepare,pause});
 try{
  playback.pause('phone-a','video','late-viewer');expect(playback.prepare('phone-a','video','late-viewer').state).toBe('paused');expect(prepare).not.toHaveBeenCalled();
  playback.prepare('phone-a','video','viewer-a');playback.prepare('phone-a','video','viewer-a');playback.prepare('phone-b','video','viewer-b');await Promise.resolve();expect(prepare).toHaveBeenCalledTimes(1);
  playback.pause('phone-a','video','viewer-a');expect(pause).not.toHaveBeenCalled();expect(playback.status('phone-a','video','viewer-b')).toBeUndefined();
  finish({cachePath:t.file});await new Promise(resolve=>setImmediate(resolve));expect(playback.status('phone-b','video','viewer-b')?.state).toBe('ready');expect(await playback.file('phone-b','video','viewer-b')).toBe(t.file);
  playback.prepare('phone-b','video','new-viewer');await Promise.resolve();const count=pause.mock.calls.length;playback.pause('phone-b','video','viewer-b');expect(pause).toHaveBeenCalledTimes(count);expect(playback.status('phone-b','video','new-viewer')?.state).toBe('preparing');
  playback.revoke('phone-b');expect(pause).toHaveBeenCalledTimes(count+1);expect(playback.status('phone-b','video','new-viewer')).toBeUndefined();
 }finally{playback.close();await t.close();}
});
it('pauses active work when the last authorized phone leaves and invalidates changed sources or cleared cache',async()=>{
 const t=await fixture(),prepare=vi.fn(async()=>({cachePath:t.file})),pause=vi.fn(),playback=new LanPlayback(t.db,{prepare,pause});
 try{
  playback.prepare('phone','video','first');await new Promise(resolve=>setImmediate(resolve));await rm(t.file);expect(await playback.file('phone','video','first')).toBeUndefined();expect(playback.status('phone','video','first')?.state).toBe('paused');
  prepare.mockImplementation(()=>new Promise(()=>{}));playback.prepare('phone','video','second');await Promise.resolve();playback.revalidate(()=>false);expect(pause).toHaveBeenCalledTimes(1);
  playback.prepare('phone','video','timed-out');await Promise.resolve();const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+16000);try{playback.revalidate(()=>true);expect(pause).toHaveBeenCalledTimes(2);}finally{clock.mockRestore();}
  playback.prepare('phone','video','third');await Promise.resolve();t.db.prepare("UPDATE media SET fingerprint='changed' WHERE id='video'").run();expect(playback.status('phone','video','third')).toBeUndefined();expect(pause).toHaveBeenCalledTimes(3);
 }finally{playback.close();await t.close();}
});

it('shares a remux between phones, isolates full conversions and cancels the last lease only',async()=>{
 const t=await fixture();
 let stopped=false;
 const remux=vi.fn((_id:string,signal:AbortSignal)=>new Promise<{cachePath:string}>((_,reject)=>{
  signal.addEventListener('abort',()=>{stopped=true;reject(Error('cancelled'));});
 }));
 const prepare=vi.fn(async()=>({cachePath:t.file})),pause=vi.fn(),playback=new LanPlayback(t.db,{prepare,pause,remux});
 try{
  playback.prepare('one','video','a',true);playback.prepare('two','video','b',true);
  await Promise.resolve();expect(remux).toHaveBeenCalledTimes(1);
  playback.prepare('one','video','c');await Promise.resolve();
  expect(stopped).toBe(false);expect(prepare).toHaveBeenCalledTimes(1);
  playback.pause('one','video','a');expect(playback.status('one','video','c')).toBeDefined();
  playback.pause('two','video','b');expect(stopped).toBe(true);
  expect(pause).not.toHaveBeenCalled();
 }finally{playback.close();await t.close();}
});
