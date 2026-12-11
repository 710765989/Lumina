import {it,expect} from 'vitest';
import {mkdtemp,mkdir,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {request as httpsRequest} from 'node:https';
import {X509Certificate} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {openDatabase} from '@lumina/storage';
import {LibraryService} from './service.js';
import {LanCertificates} from './lan-certificates.js';

it('persists a private per-PC CA, reuses certificates and renews changed-IP leaves without changing trust',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-tls-'));
 try{
  const store=new LanCertificates(root),[first,concurrent]=await Promise.all([store.prepare('127.0.0.1'),store.prepare('127.0.0.1')]);expect(first.certificate).toBe(concurrent.certificate);
  const ca=new X509Certificate(first.ca),leaf=new X509Certificate(first.certificate);expect(ca.ca).toBe(true);expect(leaf.ca).toBe(false);expect(leaf.checkIP('127.0.0.1')).toBe('127.0.0.1');expect(leaf.checkIP('192.168.1.1')).toBeUndefined();expect(leaf.verify(ca.publicKey)).toBe(true);
  const file=path.join(root,'certificates.json'),before=(await stat(file)).mtimeMs,reloaded=await new LanCertificates(root).prepare('127.0.0.1');expect(reloaded.certificate).toBe(first.certificate);expect((await stat(file)).mtimeMs).toBe(before);
  if(process.platform==='win32')expect(await readFile(file,'utf8')).not.toContain('PRIVATE KEY');else expect((await stat(file)).mode&0o777).toBe(0o600);
  const changed=await store.prepare('192.168.1.2');expect(changed.fingerprint).toBe(first.fingerprint);expect(new X509Certificate(changed.certificate).checkIP('192.168.1.2')).toBe('192.168.1.2');expect(new X509Certificate(changed.certificate).verify(ca.publicKey)).toBe(true);
  await writeFile(file,'not-json');await expect(new LanCertificates(root).prepare('127.0.0.1')).rejects.toThrow('证书文件无效');
 }finally{await rm(root,{recursive:true,force:true,maxRetries:5});}
},30000);

it('serves authenticated media over verified TLS and exposes only the public certificate on HTTP onboarding',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-https-')),db=openDatabase(path.join(root,'library.db'));let service:LibraryService|undefined;
 try{
  const assets=path.join(root,'mobile');await mkdir(assets);await writeFile(path.join(assets,'index.html'),'<html>Lumina</html>');await writeFile(path.join(assets,'manifest.webmanifest'),'{}');
  const photo=path.join(root,'test.jpg'),bytes=await sharp({create:{width:48,height:32,channels:3,background:'blue'}}).jpeg().toBuffer();await writeFile(photo,bytes);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('photo',?,'test.jpg','photo',?,1,'fp')").run(photo,bytes.length);
  service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:assets});const state=await service.lan.start('127.0.0.1',0,true);expect(state.url).toMatch(/^https:/u);expect(state.certificate?.setupUrl).toMatch(/^http:/u);
  const exported=await service.handle({type:'lan.certificate'}) as {certificate:string},ca=new X509Certificate(Buffer.from(exported.certificate,'base64')).toString();
  const request=(route:string,options:{method?:string;cookie?:string;origin?:string;body?:string;ca?:string}={})=>new Promise<{status:number;headers:import('node:http').IncomingHttpHeaders;bytes:Buffer}>((resolve,reject)=>{
   const input=httpsRequest(state.url+route,{ca:options.ca??ca,method:options.method??'GET',headers:{...options.cookie?{Cookie:options.cookie}:{},...options.origin?{Origin:options.origin}:{},...options.body?{'Content-Type':'application/json'}:{}}},response=>{const chunks:Buffer[]=[];response.on('data',chunk=>chunks.push(chunk));response.on('end',()=>resolve({status:response.statusCode!,headers:response.headers,bytes:Buffer.concat(chunks)}));});input.on('error',reject);input.end(options.body);
  });
  expect((await request('/')).status).toBe(200);expect((await request('/api/media')).status).toBe(401);expect((await request('/manifest.webmanifest')).status).toBe(200);
  const unrelated=await new LanCertificates(path.join(root,'other-ca')).prepare('127.0.0.1');await expect(request('/',{ca:unrelated.ca})).rejects.toThrow();
  const info=await request('/api/https-setup');expect(info.status).toBe(200);expect(info.headers['set-cookie']).toBeUndefined();expect(JSON.parse(info.bytes.toString())).toEqual({fingerprint:state.certificate!.fingerprint,setupUrl:state.certificate!.setupUrl,downloadPath:'/Lumina-LAN-CA.cer'});
  const publicCertificate=await request('/Lumina-LAN-CA.cer');expect(publicCertificate.status).toBe(200);expect(publicCertificate.headers['content-type']).toBe('application/x-x509-ca-cert');expect(publicCertificate.headers['content-disposition']).toContain('Lumina-LAN-CA.cer');expect(publicCertificate.headers['set-cookie']).toBeUndefined();expect(new X509Certificate(publicCertificate.bytes).fingerprint256).toBe(state.certificate!.fingerprint);expect(publicCertificate.bytes.equals(Buffer.from(exported.certificate,'base64'))).toBe(true);
  expect((await request('/Lumina-LAN-CA.cer',{origin:'http://attacker.test'})).status).toBe(403);expect((await request('/private-key.pem')).status).toBe(404);expect((await request('/api/media')).status).toBe(401);
  const pair=service.lan.pair('local'),login=await request('/api/pair',{method:'POST',origin:state.url!,body:JSON.stringify({code:pair.pairing!.code})});expect(login.status).toBe(200);expect(login.headers['set-cookie']![0]).toContain('; Secure');const cookie=login.headers['set-cookie']![0]!.split(';')[0]!;
  expect(JSON.parse((await request('/api/media',{cookie})).bytes.toString()).items.map((row:any)=>row.id)).toEqual(['photo']);expect((await request('/api/media/photo/thumbnail',{cookie})).headers['content-type']).toBe('image/jpeg');
  expect((await request('/api/server-info',{cookie})).status).toBe(200);expect((await request('/api/media',{cookie,origin:'http://attacker.test'})).status).toBe(403);
  const setup=state.certificate!.setupUrl!,guide=await fetch(setup);expect(guide.status).toBe(200);expect(guide.headers.get('set-cookie')).toBeNull();expect(await guide.text()).toContain(state.certificate!.fingerprint);
  const certificate=await fetch(setup+'/Lumina-LAN-CA.cer');expect(new X509Certificate(Buffer.from(await certificate.arrayBuffer())).fingerprint256).toBe(state.certificate!.fingerprint);
  expect((await fetch(new URL('/api/login',setup),{method:'POST',body:'{}'})).status).toBe(405);expect((await fetch(new URL('/api/media',setup))).status).toBe(404);expect((await fetch(setup+'/private-key.pem')).status).toBe(404);
  const publicText=await (await fetch(setup)).text();expect(publicText).not.toContain('PRIVATE KEY');expect(publicText).not.toContain(root);
  expect((await request('/api/logout',{method:'POST',origin:state.url!,cookie})).status).toBe(200);expect((await request('/api/media',{cookie})).status).toBe(401);
  service.lan.configure({autoStart:true,accountId:'local'});service.lan.close();await expect(fetch(setup)).rejects.toThrow();await service.lan.restore();expect(service.lan.status().url).toMatch(/^https:/u);expect(service.lan.status().certificate?.fingerprint).toBe(state.certificate?.fingerprint);expect((await request('/api/media',{cookie})).status).toBe(401);expect(db.prepare("SELECT 1 FROM tasks WHERE kind='scan'").get()).toBeUndefined();
 }finally{service?.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});}
},45000);
