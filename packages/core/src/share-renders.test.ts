import {it,expect,beforeEach,afterEach,vi} from 'vitest';
import {mkdtemp,rm,writeFile,readdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
import {openDatabase,type LuminaDatabase} from '@lumina/storage';
import {watermarkSchema} from '@lumina/contracts';
import {ShareRenders} from './share-renders.js';
import {watermarkedPhoto} from './watermark.js';
vi.mock('./watermark.js',()=>({watermarkedPhoto:vi.fn(),watermarkedVideo:vi.fn()}));
let root:string,cache:string,db:LuminaDatabase,renders:ShareRenders;
const mark=watermarkSchema.parse({text:'test'});
const tasks=()=>db.prepare("SELECT id,status FROM tasks WHERE kind='share-preview' ORDER BY rowid").all() as {id:string;status:string}[];
async function until(check:()=>boolean){for(let i=0;i<200;i++){if(check())return;await new Promise(r=>setTimeout(r,5));}throw Error('render did not settle');}
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-share-render-'));cache=path.join(root,'cache');db=openDatabase(path.join(root,'db'));for(const id of ['one','two','three'])db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1,1,?)").run(id,path.join(root,id+'.jpg'),id+'.jpg',id);renders=new ShareRenders(db,()=>cache,async()=>'',()=>{});vi.mocked(watermarkedPhoto).mockReset();});
afterEach(async()=>{await renders.pauseMedia();renders.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});});
function blocked(){const release: (()=>void)[]=[];vi.mocked(watermarkedPhoto).mockImplementation(async(_source,target,_mark,_size,signal)=>{await new Promise<void>((resolve,reject)=>{release.push(resolve);if(signal?.aborted)reject(Error('cancelled'));else signal?.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});});signal?.throwIfAborted();await writeFile(target,'render');});return release;}
it('coalesces identical work, limits concurrency and lets the waiting third image retry',async()=>{
 const release=blocked();await renders.prepare('one','original',mark);await renders.prepare('one','original',mark);await renders.prepare('two','original',mark);expect((await renders.prepare('three','original',mark)).state).toBe('preparing');expect(tasks()).toHaveLength(2);
 await until(()=>release.length===2);release[0]!();await until(()=>tasks()[0]?.status==='completed');await renders.prepare('three','original',mark);await until(()=>release.length===3);release[1]!();release[2]!();await until(()=>tasks().every(t=>t.status==='completed'));expect(watermarkedPhoto).toHaveBeenCalledTimes(3);expect((await renders.prepare('one','original',mark)).state).toBe('ready');expect(tasks()).toHaveLength(3);
});
it('persists a manual pause across service recreation and resumes through task control',async()=>{
 const release=blocked();await renders.prepare('one','original',mark);await until(()=>release.length===1);const task=tasks()[0]!;renders.control(task.id,'pause');await until(()=>!renders.active(task.id));expect(tasks()[0]?.status).toBe('paused');expect(await readdir(cache)).toEqual([]);
 renders.close();renders=new ShareRenders(db,()=>cache,async()=>'',()=>{});expect((await renders.prepare('one','original',mark)).state).toBe('paused');renders.control(task.id,'resume');await until(()=>release.length===2);release[1]!();await until(()=>tasks()[0]?.status==='completed');expect((await renders.prepare('one','original',mark)).state).toBe('ready');
});
it('waits for abort before changing cache roots and retries a temporary migration pause',async()=>{
 const release=blocked();await renders.prepare('one','original',mark);await until(()=>release.length===1);await renders.pauseMedia('one');expect(await readdir(cache)).toEqual([]);cache=path.join(root,'new-cache');await renders.prepare('one','original',mark);await until(()=>release.length===2);release[1]!();await until(()=>tasks()[0]?.status==='completed');expect((await renders.prepare('one','original',mark)).cachePath).toContain('new-cache');expect(tasks()).toHaveLength(1);
});
it('handles directory errors as failed tasks and cancels without restarting from status polling',async()=>{
 cache=path.join(root,'not-a-directory');await writeFile(cache,'file');await renders.prepare('one','original',mark);await until(()=>tasks()[0]?.status==='failed');expect((await renders.prepare('one','original',mark)).state).toBe('failed');expect(watermarkedPhoto).not.toHaveBeenCalled();
 cache=path.join(root,'cache');const release=blocked();await renders.prepare('two','original',mark);await until(()=>release.length===1);renders.control(tasks()[1]!.id,'cancel');await renders.pauseMedia();expect(tasks()[1]?.status).toBe('cancelled');expect((await renders.prepare('two','original',mark)).state).toBe('paused');expect(watermarkedPhoto).toHaveBeenCalledTimes(1);
});
