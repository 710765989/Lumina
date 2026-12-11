import {Worker} from 'node:worker_threads';
import path from 'node:path';
import {randomBytes,timingSafeEqual} from 'node:crypto';
export type KdfRecord={algorithm:'argon2id';salt:string;memorySize:65536;iterations:3;parallelism:1;hash:string};
export type DeriveKey=(password:string,salt:Buffer)=>Promise<Buffer>;
// Argon2 runs outside the core event loop. Parameters are fixed and validated;
// importing a record cannot request arbitrary memory or CPU work.
export const deriveKey:DeriveKey=(password,salt)=>new Promise((resolve,reject)=>{
 const file=process.env.LUMINA_KDF_WORKER??path.join(path.dirname(process.argv[1]??'').replace(/app\.asar(?=[\\/]|$)/u,'app.asar.unpacked'),'secure-kdf-worker.cjs');
 const worker=new Worker(file,{workerData:{password,salt:salt.toString('base64')}}),timer=setTimeout(()=>{void worker.terminate();reject(new Error('安全验证超时，请重试'));},60000);
 worker.once('message',value=>{clearTimeout(timer);void worker.terminate();if(value.error)reject(new Error('安全验证组件不可用，请检查安装文件'));else resolve(Buffer.from(value.key,'base64'));});
 worker.once('error',()=>{clearTimeout(timer);reject(new Error('安全验证组件不可用，请检查安装文件'));});
});
export async function secretHash(secret:string,derive:DeriveKey=deriveKey):Promise<KdfRecord>{const salt=randomBytes(16),key=await derive(secret,salt);try{return {algorithm:'argon2id',salt:salt.toString('hex'),memorySize:65536,iterations:3,parallelism:1,hash:key.toString('hex')};}finally{key.fill(0);}}
export function validKdf(value:any):value is KdfRecord{return value?.algorithm==='argon2id'&&value.memorySize===65536&&value.iterations===3&&value.parallelism===1&&/^[a-f0-9]{32}$/u.test(value.salt)&&/^[a-f0-9]{64}$/u.test(value.hash);}
export async function verifySecret(secret:string,record:KdfRecord,derive:DeriveKey=deriveKey){if(!validKdf(record))throw new Error('安全凭据格式无效');const key=await derive(secret,Buffer.from(record.salt,'hex'));try{return timingSafeEqual(key,Buffer.from(record.hash,'hex'));}finally{key.fill(0);}}
export function recoveryCode(){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',bytes=randomBytes(24);return Array.from(bytes,byte=>alphabet[byte&31]).join('').match(/.{1,4}/gu)!.join('-');}
export function normalizeCode(code:string){return code.toUpperCase().replace(/[\s-]/gu,'');}
