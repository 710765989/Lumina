import {afterEach,beforeEach,expect,it} from 'vitest';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {openDatabase,createAlbum,addMediaToAlbum,type LuminaDatabase} from '@lumina/storage';
import {rolePresets} from '@lumina/contracts';
import {LibraryService} from './service.js';
let root:string,db:LuminaDatabase,service:LibraryService,admin:string;
const password='isolated-password-456',command=(input:unknown)=>service.handle(input) as Promise<any>;
function open(){db=openDatabase(path.join(root,'library.db'));service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:path.join(root,'assets'),maintenanceOnly:true});}
async function reopen(){service.close();db.close();await new Promise(resolve=>setImmediate(resolve));open();}
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-lan-startup-'));await mkdir(path.join(root,'assets'));await writeFile(path.join(root,'assets/index.html'),'LAN fixture');open();admin=(await command({type:'security.setup',username:'admin',password})).user.id;});
afterEach(async()=>{service.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});});
async function settings(){await service.lan.start('127.0.0.1',0);service.lan.pair(admin);service.lan.close();return service.lan.status().preferences;}
it('keeps fresh installations off and persists last address, actual port and chosen account independently of automatic startup',async()=>{
 expect(service.lan.status().preferences).toEqual({autoStart:false,https:false,address:'',port:8765,accountId:''});await service.lan.restore();expect(service.lan.status().running).toBe(false);
 const saved=await settings();expect(saved.address).toBe('127.0.0.1');expect(saved.port).toBeGreaterThanOrEqual(1024);expect(saved.accountId).toBe(admin);
 await reopen();expect(service.lan.status().preferences).toEqual(saved);await service.lan.restore();expect(service.lan.status().running).toBe(false);
});
it('restores a saved listener before desktop login while keeping pairing codes and phone sessions temporary',async()=>{
 await settings();await command({type:'lan.configure',autoStart:true});const saved=service.lan.status().preferences;
 await reopen();expect(service.security.status().user).toBeNull();await service.lan.restore();const state=service.lan.status();expect(state.running).toBe(true);expect(state.url).toBe(`http://127.0.0.1:${saved.port}`);expect(state.pairing).toBeNull();expect(state.devices).toEqual([]);expect(state.startupError).toBeNull();
 const response=await fetch(state.url+'/api/login',{method:'POST',headers:{Origin:state.url!,'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password})});expect(response.status).toBe(200);expect(service.security.status().user).toBeNull();
});
it('reopens only the saved account scope and does not broaden its album permissions',async()=>{
 const album=createAlbum(db,'授权相册');db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('allowed',?,'allowed.jpg','photo',10,1,'fp'),('blocked',?,'blocked.jpg','photo',10,1,'fp')").run(path.join(root,'allowed.jpg'),path.join(root,'blocked.jpg'));addMediaToAlbum(db,album.id,['allowed']);
 const user=await command({type:'security.create',username:'phone',password,albumAccessMode:'selected'});await command({type:'security.update',id:user.id,displayName:'手机用户',enabled:true,role:'member',permissions:rolePresets.guest,albumAccessMode:'selected',albumRules:[{albumId:album.id,view:true,export:false}]});
 await settings();await command({type:'lan.configure',accountId:user.id,autoStart:true});await reopen();await service.lan.restore();const state=service.lan.status();expect(state.preferences.accountId).toBe(user.id);
 const code=service.lan.pair(state.preferences.accountId).pairing!.code,response=await fetch(state.url+'/api/pair',{method:'POST',headers:{Origin:state.url!,'Content-Type':'application/json'},body:JSON.stringify({code})}),cookie=response.headers.get('set-cookie')!.split(';')[0]!;
 expect((await (await fetch(state.url+'/api/media',{headers:{Cookie:cookie}})).json()).items.map((row:any)=>row.id)).toEqual(['allowed']);
});
it('keeps a manual stop temporary and disabling automatic startup prevents the next launch',async()=>{
 await settings();await command({type:'lan.configure',autoStart:true});await service.lan.restore();await command({type:'lan.stop'});expect(service.lan.status().preferences.autoStart).toBe(true);
 await command({type:'lan.configure',autoStart:false});const saved=service.lan.status().preferences;await reopen();await service.lan.restore();expect(service.lan.status().running).toBe(false);expect(service.lan.status().preferences).toEqual(saved);
});
it('preserves an unavailable saved address and reports failure without choosing another network',async()=>{
 const saved=await settings();await command({type:'lan.configure',address:'192.0.2.123'});await expect(command({type:'lan.configure',autoStart:true})).rejects.toThrow('网络地址当前不可用');
 db.prepare("UPDATE settings SET value_json=? WHERE key='lan-view-preferences'").run(JSON.stringify({...saved,address:'192.0.2.123',autoStart:true}));await reopen();await service.lan.restore();expect(service.lan.status()).toMatchObject({running:false,startupError:expect.stringContaining('网络地址当前不可用'),preferences:{address:'192.0.2.123',autoStart:true}});
});
it('reports a disabled or deleted scope without choosing an administrator or local-library fallback',async()=>{
 await settings();await command({type:'lan.configure',autoStart:true});db.prepare('UPDATE accounts SET enabled=0 WHERE id=?').run(admin);await reopen();await service.lan.restore();expect(service.lan.status()).toMatchObject({running:false,startupError:expect.stringContaining('不存在或已停用'),preferences:{accountId:admin,autoStart:true}});
});
it('reports an occupied port and keeps the remembered choices for manual retry',async()=>{
 const saved=await settings();await command({type:'lan.configure',autoStart:true});const occupied=createServer();await new Promise<void>(resolve=>occupied.listen(saved.port,'127.0.0.1',resolve));
 try{await reopen();await service.lan.restore();expect(service.lan.status()).toMatchObject({running:false,startupError:expect.stringContaining('端口已被占用'),preferences:{port:saved.port,autoStart:true}});}finally{await new Promise<void>(resolve=>occupied.close(()=>resolve()));}
 await service.lan.restore();expect(service.lan.status()).toMatchObject({running:true,startupError:null});
});
it('cancels pending startup on shutdown without reopening the listener or overwriting its saved preference',async()=>{
 await settings();await command({type:'lan.configure',autoStart:true});const pending=service.lan.restore();service.lan.close();await pending;expect(service.lan.status()).toMatchObject({running:false,startupError:null,preferences:{autoStart:true}});
});
it('allows only administrators to change remembered network settings',async()=>{
 await settings();const saved=service.lan.status().preferences;await command({type:'security.create',username:'viewer',password});await command({type:'security.login',username:'viewer',password});await expect(command({type:'lan.configure',autoStart:true})).rejects.toThrow('管理员');expect(service.lan.status().preferences).toEqual(saved);
});
it('invalidates an unused pairing code when its default access scope changes',async()=>{
 await settings();await service.lan.start('127.0.0.1',0);const old=service.lan.pair(admin).pairing!.code;const user=await command({type:'security.create',username:'phone',password});await command({type:'lan.configure',accountId:user.id});expect(service.lan.status().pairing).toBeNull();
 const url=service.lan.status().url!,response=await fetch(url+'/api/pair',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({code:old})});expect(response.status).toBe(401);expect(service.lan.status().preferences.accountId).toBe(user.id);
});
