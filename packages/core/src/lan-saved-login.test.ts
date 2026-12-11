import {it,expect} from 'vitest';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {request as httpsRequest} from 'node:https';
import {X509Certificate} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {openDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';
import {LanSavedLogin} from './lan-saved-login.js';
it('stores only hashed expiring credentials and supports revoke, replacement and disable-auto',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-remember-')),db=openDatabase(path.join(root,'library.db'));const service=new LibraryService(db);
 try{
  const admin:any=await service.handle({type:'security.setup',username:'admin',password:'test-password-123'}),store=new LanSavedLogin(db);
  const cookie=store.save(undefined,admin.user.id,'1:1','admin',true).split(';')[0]!;
  expect(cookie).toMatch(/^lumina_remember=[a-f0-9]{64}$/u);const row=store.read(cookie)!;expect(row.autoLogin).toBe(true);expect(JSON.stringify(db.prepare('SELECT * FROM lan_saved_logins').all())).not.toContain(cookie.split('=')[1]);
  store.disableAuto(cookie);expect(new LanSavedLogin(db).read(cookie)?.autoLogin).toBe(false);
  const replacement=store.save(cookie,admin.user.id,'1:1','admin',false).split(';')[0]!;expect(store.read(cookie)).toBeUndefined();expect(store.read(replacement)).toBeDefined();
  db.prepare('UPDATE lan_saved_logins SET expires_at=0').run();expect(store.read(replacement)).toBeUndefined();
  const final=store.save(undefined,admin.user.id,'1:1','admin',true);expect(final).toContain('HttpOnly; Secure; SameSite=Strict; Path=/api');expect(store.forget(final)).toContain('Max-Age=0');expect(store.read(final)).toBeUndefined();
 }finally{service.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});}
});
it('restores saved HTTPS login after LAN restart, requires auto opt-in, invalidates changed permissions and releases sessions',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-remember-api-')),db=openDatabase(path.join(root,'library.db'));const assets=path.join(root,'mobile');await mkdir(assets);await writeFile(path.join(assets,'index.html'),'Lumina');const service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:assets});
 try{
  const password='isolated-password-123',admin:any=await service.handle({type:'security.setup',username:'admin',password});let state=await service.lan.start('127.0.0.1',0,true);
  const exported:any=await service.handle({type:'lan.certificate'}),ca=new X509Certificate(Buffer.from(exported.certificate,'base64')).toString();
  const request=(route:string,cookie='',body?:unknown,origin?:string)=>new Promise<{status:number;cookies:string[];data:any}>((resolve,reject)=>{
   const req=httpsRequest(state.url+route,{ca,method:body===undefined?'GET':'POST',headers:{...cookie?{Cookie:cookie}:{},...body===undefined?{}:{Origin:origin??state.url!,'Content-Type':'application/json'}}},res=>{const chunks:Buffer[]=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>resolve({status:res.statusCode!,cookies:res.headers['set-cookie']??[],data:JSON.parse(Buffer.concat(chunks).toString())}));});req.on('error',reject);req.end(body===undefined?undefined:JSON.stringify(body));
  });
  const login=await request('/api/login','',{username:'admin',password,rememberPassword:true});expect(login.status).toBe(200);const remembered=login.cookies.find(v=>v.startsWith('lumina_remember='))!.split(';')[0]!,session=login.cookies.find(v=>v.startsWith('lumina_lan='))!.split(';')[0]!;
  expect((await request('/api/login-options',remembered)).data.saved.autoLogin).toBe(false);expect((await request('/api/login-saved',remembered,{automatic:true})).status).toBe(401);
  expect((await request('/api/login-saved',remembered,{autoLogin:true},'https://evil.example')).status).toBe(403);
  const saved=await request('/api/login-saved',remembered+'; '+session,{autoLogin:true});expect(saved.status).toBe(200);expect(service.lan.status().devices).toHaveLength(1);expect((await service.handle({type:'security.status'}) as any).user.id).toBe(admin.user.id);
  service.lan.close();state=await service.lan.start('127.0.0.1',0,true);
  expect((await request('/api/session',session)).status).toBe(401);const restored=await request('/api/login-saved',remembered,{automatic:true});expect(restored.status).toBe(200);
  const current=restored.cookies[0]!.split(';')[0]!;expect((await request('/api/logout',remembered+'; '+current,{})).status).toBe(200);expect(service.lan.status().devices).toHaveLength(0);expect((await request('/api/login-options',remembered)).data.saved.autoLogin).toBe(false);expect((await request('/api/login-saved',remembered,{automatic:true})).status).toBe(401);
  expect((await request('/api/login-saved',remembered,{})).status).toBe(200);db.prepare('UPDATE accounts SET policy_version=policy_version+1 WHERE id=?').run(admin.user.id);expect((await request('/api/login-saved',remembered,{})).status).toBe(401);expect((await request('/api/login-options',remembered)).data.saved).toBeNull();
  const again=await request('/api/login','',{username:'admin',password,autoLogin:true});const remembered2=again.cookies.find(v=>v.startsWith('lumina_remember='))!.split(';')[0]!;expect((await request('/api/forget-login',remembered2,{})).status).toBe(200);expect((await request('/api/login-saved',remembered2,{})).status).toBe(401);
  service.lan.close();state=await service.lan.start('127.0.0.1',0,false);const blocked=await fetch(state.url+'/api/login',{method:'POST',headers:{Origin:state.url!,'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password,rememberPassword:true})});expect(blocked.status).toBe(400);expect(service.lan.status().devices).toHaveLength(0);
 }finally{service.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});}
},45000);
