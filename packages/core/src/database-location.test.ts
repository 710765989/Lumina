import {afterEach,beforeEach,expect,it} from 'vitest';
import {mkdir,mkdtemp,readFile,rename,rm,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createAlbum,readOnlyDatabase,addLibraryRoot} from '@lumina/storage';
import {openLocatedDatabase,activeDatabase} from './database-location.js';
import {LibraryService} from './service.js';

let root:string,profile:string,folder:string,cache:string,session:Awaited<ReturnType<typeof openLocatedDatabase>>|undefined,service:LibraryService;
const cmd=(type:string,values:object={})=>service.handle({type:'database.'+type,...values}) as Promise<any>;
async function start(){
 session=await openLocatedDatabase(profile);
 service=new LibraryService(session.db,cache,{profileDatabase:profile,maintenanceOnly:true});
}
function stop(){
 if(!session)return;
 service.close();session.db.close();session.release();session=undefined;
}
async function schedule(keep=true){
 const preview=await cmd('preview',{directory:folder});
 expect(preview.bytes).toBeGreaterThan(0);
 return cmd('schedule',{token:preview.token,keep,confirm:true});
}
beforeEach(async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-db-move-'));
 profile=path.join(root,'profile','lumina.db');folder=path.join(root,'目标');cache=path.join(root,'cache');
 await mkdir(folder);await mkdir(cache);await start();
});
afterEach(async()=>{stop();await rm(root,{recursive:true,force:true,maxRetries:4});});
it('moves at startup, includes late writes, retains a verified copy and reopens the new location',async()=>{
 const vault=service.vault.location.directory;
 createAlbum(session!.db,'before');await schedule();
 expect(await activeDatabase(profile)).toBe(profile);
 createAlbum(session!.db,'late');stop();await start();
 const target=path.join(folder,'lumina.db'),state=await cmd('status');
 expect(state).toMatchObject({database:target,pending:null,result:{ok:true}});
 expect(await activeDatabase(profile)).toBe(target);
 expect(service.vault.location.directory).toBe(vault);
 expect(service.cacheLocation.settings().directory).toBe(cache);
 expect(session!.db.prepare('SELECT count(*) AS n FROM albums').get()).toEqual({n:2});
 const saved=readOnlyDatabase(state.result.previous);
 try{expect(saved.prepare('SELECT count(*) AS n FROM albums').get()).toEqual({n:2});}finally{saved.close();}
 createAlbum(session!.db,'after');stop();await start();
 expect(session!.db.prepare('SELECT count(*) AS n FROM albums').get()).toEqual({n:3});
 const next=path.join(root,'next');await mkdir(next);folder=next;await schedule(false);stop();await start();
 expect(await activeDatabase(profile)).toBe(path.join(next,'lumina.db'));
 await expect(stat(target)).rejects.toMatchObject({code:'ENOENT'});
 expect(session!.db.prepare('SELECT count(*) AS n FROM albums').get()).toEqual({n:3});
},15000);
it('cancels a pending move and rejects reuse of the confirmation token',async()=>{
 const {token}=await cmd('preview',{directory:folder});
 await cmd('schedule',{token,keep:true,confirm:true});
 await cmd('cancel');
 await expect(cmd('schedule',{token,keep:true,confirm:true})).rejects.toThrow('过期');
 stop();await start();expect(session!.db.name).toBe(profile);
});
it('keeps both the original and unrelated destination files if a folder changes before restart',async()=>{
 createAlbum(session!.db,'safe');await schedule(false);stop();
 const collision=path.join(folder,'lumina.db');await writeFile(collision,'unrelated');
 await start();
 expect(await readFile(collision,'utf8')).toBe('unrelated');
 expect(await cmd('status')).toMatchObject({database:profile,result:{ok:false},pending:null});
 expect(session!.db.prepare('SELECT name FROM albums').get()).toEqual({name:'safe'});
});
it('never creates a blank replacement when the active disk disappears',async()=>{
 await schedule();stop();await start();stop();await rename(folder,folder+'-offline');
 await expect(openLocatedDatabase(profile)).rejects.toThrow('不可用');
 await expect(stat(folder)).rejects.toMatchObject({code:'ENOENT'});
 await rename(folder+'-offline',folder);await start();expect(session!.db.name).toBe(path.join(folder,'lumina.db'));
});
it('rejects overlap with the current data, media, cache and vault and rejects active work',async()=>{
 const media=path.join(root,'photos');await mkdir(media);addLibraryRoot(session!.db,media);
 for(const directory of [path.dirname(profile),media,cache,service.vault.location.directory]){
  await expect(cmd('preview',{directory})).rejects.toThrow('重叠');
 }
 session!.db.prepare("INSERT INTO tasks(id,kind,status,total) VALUES('active','scan','running',1)").run();
 await expect(schedule()).rejects.toThrow('任务');
});
it('does not expose database paths or migration controls to members',async()=>{
 await service.handle({type:'security.setup',username:'owner',password:'password-123'});
 await service.handle({type:'security.create',username:'other',password:'password-123'});
 await service.handle({type:'security.logout'});
 await service.handle({type:'security.login',username:'other',password:'password-123'});
 await expect(cmd('status')).rejects.toThrow('管理员');
 await expect(cmd('preview',{directory:folder})).rejects.toThrow('管理员');
},12000);
