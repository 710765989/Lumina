import {beforeEach,afterEach,it,expect} from 'vitest';
import {request,createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import {openDatabase,hideMedia,createAlbum,addMediaToAlbum,type LuminaDatabase} from '@lumina/storage';
import {publicOriginSchema,rolePresets} from '@lumina/contracts';
import {LibraryService} from './service.js';

let root:string,db:LuminaDatabase,service:LibraryService,backend:string,key:string,bytes:Buffer;
const origin='https://gallery.example.test',password='local-fixture-account',host=new URL(origin).host;
const command=(input:unknown)=>service.handle(input) as Promise<any>;
function open(){
 db=openDatabase(path.join(root,'test.db'));
 service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:path.join(root,'assets'),maintenanceOnly:true});
}
async function freePort(){
 const probe=createServer();await new Promise<void>(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=(probe.address() as {port:number}).port;
 await new Promise<void>(resolve=>probe.close(()=>resolve()));return port;
}
beforeEach(async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-remote-'));await mkdir(path.join(root,'assets'));
 await writeFile(path.join(root,'assets/index.html'),'fixture');open();
 bytes=await sharp({create:{width:50,height:50,channels:3,background:'#354254'}}).jpeg().toBuffer();
 for(const id of ['visible','hidden','another']){
  const file=path.join(root,id+'.jpg');await writeFile(file,bytes);
  db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,1,?)").run(id,file,id+'.jpg',bytes.length,id);
 }
 hideMedia(db,'hidden');
});
afterEach(async()=>{service.close();db.close();await rm(root,{force:true,recursive:true,maxRetries:5});});
async function start(options={}){
 await command({type:'security.setup',username:'admin',password});
 key=(await command({type:'lan.publicRotateSecret'})).secret;
 await command({type:'lan.publicConfigure',origin,port:await freePort(),...options});
 const state=await command({type:'lan.publicStart'});backend=state.backendUrl;
 expect(state.starting).toBe(false);expect(backend).toMatch(/^http:\/\/127\.0\.0\.1:/u);
}
function send(route:string,body?:object,cookie='',headers:Record<string,string>={},lan=''){
 const data=Buffer.isBuffer(body)?body:body?Buffer.from(JSON.stringify(body)):undefined;
 return new Promise<{status:number;cookies:string[];value:any;bytes:Buffer}>((resolve,reject)=>{
  const req=request((lan||backend)+route,{agent:false,method:data?'POST':'GET',headers:{
   ...lan?{}:{Host:host,'X-Lumina-Proxy-Key':key},
   ...data?{Origin:lan||origin,'Content-Type':Buffer.isBuffer(body)?'application/octet-stream':'application/json'}:{},
   Cookie:cookie,...headers
  }},res=>{const chunks:Buffer[]=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>{
    const bytes=Buffer.concat(chunks);resolve({status:res.statusCode!,cookies:res.headers['set-cookie']??[],bytes,value:res.headers['content-type']?.includes('json')?JSON.parse(bytes.toString()):null});
  });});req.once('error',reject);req.end(data);
 });
}
const signIn=async(username='admin',lan='')=>{
 const result=await send('/api/login',{username,password},'',{},lan);
 expect(result.status).toBe(200);return result.cookies[0]!.split(';')[0]!;
};
it('defaults off, requires a configured account and a qualified HTTPS origin, stores no plaintext key',async()=>{
 expect(await command({type:'lan.publicStatus'})).toMatchObject({running:false,accountsEnabled:false,hasSecret:false,preferences:{autoStart:false,allowShares:false,allowUploads:false,allowEdits:false}});
 await expect(command({type:'lan.publicStart'})).rejects.toThrow('账号');
 for(const bad of ['http://a.test','https://localhost','https://127.0.0.1','https://[::1]','https://example.test/path','https://a.test?x','https://a.test#x','https://a.test:0','https://a..test','https://a.local','https://name@a.test'])expect(publicOriginSchema.safeParse(bad).success).toBe(false);
 expect(publicOriginSchema.parse('https://Gallery.Example.test:443/')).toBe(origin);
 await start();expect(JSON.stringify(await command({type:'lan.publicStatus'}))).not.toContain(key);
 expect(JSON.stringify(db.prepare('SELECT * FROM settings').all())).not.toContain(key);
 await expect(command({type:'lan.publicRotateSecret'})).rejects.toThrow('关闭');
});
it('serves account-only login and enforces local proxy, domain, origin and default view policy',async()=>{
 await start();
 expect((await send('/')).status).toBe(200);
 expect((await send('/api/login-options')).value).toMatchObject({pairAvailable:false,publicAccess:true});
 expect((await send('/api/media')).status).toBe(401);
 for(const route of ['/api/pair','/api/https-setup','/Lumina-LAN-CA.cer'])expect((await send(route)).status).toBe(403);
 const invalidHeaders:Record<string,string>[]=[{'X-Lumina-Proxy-Key':''},{Host:'other.example.test'},{Origin:'https://other.example.test'}];
 for(const header of invalidHeaders)expect((await send('/api/ping',undefined,'',header)).status).toBe(403);
 expect((await send('/api/login',{username:'admin',password},'',{Origin:''})).status).toBe(403);
 const cookie=await signIn();
 expect((await send('/api/permissions',undefined,cookie)).value).toMatchObject({editTags:false,editAlbums:false,upload:false,admin:false,deleteMedia:false,sharing:false});
 expect((await send('/api/media',undefined,cookie)).value.items).toHaveLength(2);
 expect((await send('/api/media/hidden/thumbnail',undefined,cookie)).status).toBe(404);
 for(const route of ['/api/uploads','/api/edit','/api/shares','/api/shared/access'])expect((await send(route,{},cookie)).status).toBe(403);
 const devices=(await command({type:'lan.publicStatus'})).devices;expect(devices).toHaveLength(1);
 await command({type:'lan.publicDisconnect',id:devices[0].id});expect((await send('/api/session',undefined,cookie)).status).toBe(401);
});
it('keeps LAN independent and scopes public shares to the configured origin and key',async()=>{
 await start({allowShares:true});const lan=(await service.lan.start('127.0.0.1',0)).url!;
 const local=await signIn('admin',lan),remote=await signIn();
 const options={mediaIds:['visible'],hours:1,download:false,password:'temporary-share-pass'};
 const inside=await send('/api/shares',options,local,{},lan),outside=await send('/api/shares',options,remote);
 expect(inside.status).toBe(200);expect(outside.status).toBe(200);
 expect((await send('/api/shares',undefined,remote)).value.items).toHaveLength(1);
 const unlock=(secret:string,url='')=>send('/api/shared/access',{secret,password:options.password},'',{},url);
 expect((await unlock(inside.value.secret)).status).toBe(401);
 expect((await unlock(outside.value.secret,lan)).status).toBe(401);
 const shared=await unlock(outside.value.secret);expect(shared.value.items.map((m:any)=>m.id)).toEqual(['visible']);
 expect(shared.cookies[0]).toContain('Secure');
 const recipient=shared.cookies[0]!.split(';')[0]!;
 expect((await send('/api/shared/media/visible/thumbnail',undefined,recipient)).status).toBe(200);
 expect((await send('/api/shared/media/visible/original',undefined,recipient)).status).toBe(403);
 await command({type:'lan.stop'});expect((await send('/api/media',undefined,remote)).status).toBe(200);
 await send('/api/shares/'+outside.value.id+'/revoke',{},remote);
 expect((await send('/api/shared/media/visible/thumbnail',undefined,recipient)).status).toBe(401);
 const lanAgain=(await service.lan.start('127.0.0.1',0)).url!,other=await signIn('admin',lanAgain);
 await command({type:'lan.publicStop'});expect((await send('/api/session',undefined,other,{},lanAgain)).status).toBe(200);
});
it('persists auto-start, forgets previous public sign-ins after key rotation and shuts down on account disable',async()=>{
 await start({autoStart:true});
 const login=await send('/api/login',{username:'admin',password,autoLogin:true});
 expect(login.cookies[0]).toContain('Secure');const saved=login.cookies.find(c=>c.startsWith('lumina_remember='))!.split(';')[0]!;
 service.close();db.close();open();await service.lan.publicAccess.restore();
 expect(service.lan.publicAccess.running).toBe(true);
 expect((await send('/api/login-saved',{automatic:true},saved)).status).toBe(200);
 await command({type:'security.login',username:'admin',password});
 await command({type:'lan.publicStop'});key=(await command({type:'lan.publicRotateSecret'})).secret;
 await command({type:'lan.publicStart'});expect((await send('/api/login-options',undefined,saved)).value.saved).toBeNull();
 await command({type:'security.disable',password});
 expect(await command({type:'lan.publicStatus'})).toMatchObject({running:false,preferences:{autoStart:false}});
});
it('retains member album boundaries and upload review with optional writes enabled',async()=>{
 await start({allowEdits:true,allowUploads:true,allowShares:true});
 const album=createAlbum(db,'Member');addMediaToAlbum(db,album.id,['visible']);
 const member=await command({type:'security.create',username:'reader',password});
 await command({type:'security.update',id:member.id,role:'member',enabled:true,permissions:{...rolePresets.guest,upload:true},albumAccessMode:'selected',albumRules:[{albumId:album.id,view:true,export:false}]});
 await command({type:'lan.configureWrites',directory:path.join(root,'uploads'),reviewMembers:true,maxMB:1});
 const cookie=await signIn('reader');
 expect((await send('/api/media',undefined,cookie)).value.items.map((m:any)=>m.id)).toEqual(['visible']);
 expect((await send('/api/media/visible/original',undefined,cookie)).status).toBe(403);
 const begun=await send('/api/uploads',{clientId:randomUUID(),name:'new.jpg',size:bytes.length,albumId:album.id},cookie);
 expect(begun.status).toBe(200);
 expect((await send('/api/uploads/'+begun.value.id+'/chunk?offset=0',bytes,cookie)).status).toBe(200);
 expect((await send('/api/uploads/'+begun.value.id+'/complete',{},cookie)).value.state).toBe('review');
 const admin=await signIn();
 expect((await send('/api/edit',{type:'albums.create',name:'Remote album'},admin)).status).toBe(200);
 await command({type:'security.login',username:'reader',password});
 await expect(command({type:'lan.publicStatus'})).rejects.toThrow('管理员');
});

it('reports a busy port on restore and allows retry after the port is released',async()=>{
 const occupied=createServer();
 await new Promise<void>(resolve=>occupied.listen(0,'127.0.0.1',resolve));
 try{
  await command({type:'security.setup',username:'admin',password});
  await command({type:'lan.publicRotateSecret'});
  await command({type:'lan.publicConfigure',origin,port:(occupied.address() as {port:number}).port,autoStart:true});
  await service.lan.publicAccess.restore();
  expect(await command({type:'lan.publicStatus'})).toMatchObject({starting:false,running:false,backendUrl:null,startupError:expect.stringContaining('占用')});
 }finally{await new Promise<void>(resolve=>occupied.close(()=>resolve()));}
 expect(await command({type:'lan.publicStart'})).toMatchObject({running:true,startupError:null});
});
it('cancels a pending startup without reopening the listener or affecting later starts',async()=>{
 await start({autoStart:true});const access=service.lan.publicAccess;
 access.stop();const pending=access.restore();access.stop();await pending;
 expect(access.status()).toMatchObject({running:false,starting:false,startupError:null});
 expect(await access.start()).toMatchObject({running:true,starting:false});
});
