/// <reference path="./node-forge.d.ts" />
import {generateKeyPair,randomBytes,X509Certificate,createPrivateKey} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import forge from 'node-forge';

type Stored={version:1;ca:string;caKey:string;certificate:string;key:string;address:string};
export type LanCertificate={ca:string;certificate:string;key:string;fingerprint:string;expiresAt:string;address:string};
const keys=()=>new Promise<{publicKey:string;privateKey:string}>((resolve,reject)=>generateKeyPair('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}},(error,publicKey,privateKey)=>error?reject(error):resolve({publicKey,privateKey})));
// Windows keys are protected for this OS account with DPAPI, not a password
// stored next to the certificate. Secrets travel only over child stdin/stdout.
async function protect(value:string,decrypt=false){
 if(process.platform!=='win32')return value;
 const script=`$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());$r=[Security.Cryptography.ProtectedData]::${decrypt?'Unprotect':'Protect'}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($r))`;
 return new Promise<string>((resolve,reject)=>{
  const child=spawn(path.join(process.env.SystemRoot??'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});let output='',done=false;
  const fail=()=>{if(done)return;done=true;clearTimeout(timer);reject(new Error('无法保护或读取 HTTPS 私钥，请使用创建证书时的 Windows 账号'));};
  const timer=setTimeout(()=>{child.kill();fail();},15000);child.on('error',fail);child.stdin.on('error',fail);child.stderr.resume();child.stdout.on('data',chunk=>{output+=chunk;if(output.length>32768){child.kill();fail();}});
  child.on('close',code=>{if(done)return;if(code!==0){fail();return;}done=true;clearTimeout(timer);try{resolve(decrypt?Buffer.from(output.trim(),'base64').toString('utf8'):output.trim());}catch{reject(new Error('HTTPS 私钥保护数据无效'));}});
  child.stdin.end(decrypt?value:Buffer.from(value).toString('base64'));
 });
}
function certificate(publicKey:string,name:string,issuer:any,issuerKey:any,ca=false,address=''){
 const cert=forge.pki.createCertificate();cert.publicKey=forge.pki.publicKeyFromPem(publicKey);cert.serialNumber='01'+randomBytes(19).toString('hex');cert.validity.notBefore=new Date(Date.now()-5*60000);cert.validity.notAfter=new Date(Date.now()+(ca?5*365:90)*86400000);
 cert.setSubject([{name:'commonName',value:name}]);cert.setIssuer(issuer?.subject.attributes??cert.subject.attributes);
 cert.setExtensions(ca?[{name:'basicConstraints',cA:true,pathLenConstraint:0,critical:true},{name:'keyUsage',keyCertSign:true,cRLSign:true,critical:true},{name:'subjectKeyIdentifier'}]:[{name:'basicConstraints',cA:false,critical:true},{name:'keyUsage',digitalSignature:true,keyEncipherment:true,critical:true},{name:'extKeyUsage',serverAuth:true},{name:'subjectAltName',altNames:[{type:7,ip:address}]},{name:'subjectKeyIdentifier'},{name:'authorityKeyIdentifier',keyIdentifier:issuer.generateSubjectKeyIdentifier().getBytes()}]);
 cert.sign(issuerKey,forge.md.sha256.create());return cert;
}
export class LanCertificates{
 private current?:LanCertificate;private pending?:Promise<LanCertificate>;
 constructor(private directory:string){}
 async prepare(address:string):Promise<LanCertificate>{
  if(this.current?.address===address&&Date.parse(this.current.expiresAt)>Date.now()+86400000)return this.current;
  if(this.pending){await this.pending;return this.prepare(address);}
  const work=this.load(address);this.pending=work;
  try{return this.current=await work;}finally{this.pending=undefined;}
 }
 private async load(address:string){
  if(!/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(address))throw new Error('HTTPS 证书需要有效的局域网 IPv4 地址');
  const file=path.join(this.directory,'certificates.json');let stored:Stored|undefined;
  try{stored=JSON.parse(await readFile(file,'utf8'));if(stored?.version!==1)throw Error();}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw new Error('HTTPS 证书文件无效，请保留文件并检查证书设置');}
  let ca:any,caKey:string;
  if(stored){
   try{const root=new X509Certificate(stored.ca);if(!root.ca||!root.verify(root.publicKey))throw Error();caKey=await protect(stored.caKey,true);if(!root.checkPrivateKey(createPrivateKey(caKey)))throw Error();ca=forge.pki.certificateFromPem(stored.ca);if(Date.parse(root.validTo)<Date.now()+120*86400000)stored=undefined;}
   catch{throw new Error('HTTPS 证书或私钥无法读取，请使用原 Windows 账号并检查证书文件');}
  }
  if(!stored){const pair=await keys();caKey=pair.privateKey;ca=certificate(pair.publicKey,'Lumina Local CA '+randomBytes(4).toString('hex'),null,forge.pki.privateKeyFromPem(caKey),true);}
  if(stored?.address===address){try{const leaf=new X509Certificate(stored.certificate),key=await protect(stored.key,true);if(leaf.checkIP(address)&&leaf.verify(new X509Certificate(stored.ca).publicKey)&&leaf.checkPrivateKey(createPrivateKey(key))&&Date.parse(leaf.validTo)>Date.now()+86400000)return this.result(stored.ca,stored.certificate,key,address);}catch{throw new Error('HTTPS 服务证书或私钥无效，请检查证书文件');}}
  const pair=await keys(),leaf=certificate(pair.publicKey,'Lumina LAN',ca,forge.pki.privateKeyFromPem(caKey!),false,address),caPem=forge.pki.certificateToPem(ca),pem=forge.pki.certificateToPem(leaf);
  const value:Stored={version:1,ca:caPem,caKey:stored?.caKey??await protect(caKey!),certificate:pem,key:await protect(pair.privateKey),address};
  await mkdir(this.directory,{recursive:true,mode:0o700});const temporary=file+'.'+randomBytes(8).toString('hex')+'.tmp';
  try{await writeFile(temporary,JSON.stringify(value),{flag:'wx',mode:0o600});await rename(temporary,file);}finally{await rm(temporary,{force:true});}
  return this.result(caPem,pem,pair.privateKey,address);
 }
 private result(ca:string,certificate:string,key:string,address:string):LanCertificate{return {ca,certificate,key,address,fingerprint:new X509Certificate(ca).fingerprint256,expiresAt:new X509Certificate(certificate).validTo};}
}
