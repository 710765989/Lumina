import {createCipheriv,createDecipheriv,randomBytes,hkdfSync,createHash} from 'node:crypto';
import {open,unlink,lstat} from 'node:fs/promises';
const magic=Buffer.from('LUMVLT01'),chunkSize=1024*1024;
export function seal(key:Buffer,bytes:Buffer,aad:string){const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(aad));const ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()]);return Buffer.concat([nonce,cipher.getAuthTag(),ciphertext]);}
export function unseal(key:Buffer,bytes:Buffer,aad:string){if(bytes.length<28)throw new Error('加密内容不完整');const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAAD(Buffer.from(aad));decipher.setAuthTag(bytes.subarray(12,28));try{return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);}catch{throw new Error('加密内容校验失败，文件可能已损坏或被修改');}}
const fileKey=(master:Buffer,id:string,kind:string)=>Buffer.from(hkdfSync('sha256',master,Buffer.from(id),Buffer.from('Lumina-vault-v1:'+kind),32));
type Header={id:string;kind:string;size:number;chunkSize:number};
async function writeAll(file:Awaited<ReturnType<typeof open>>,bytes:Buffer){let offset=0;while(offset<bytes.length){const result=await file.write(bytes,offset,bytes.length-offset);if(!result.bytesWritten)throw new Error('加密文件写入失败');offset+=result.bytesWritten;}}
async function exact(file:Awaited<ReturnType<typeof open>>,length:number,position:number){const bytes=Buffer.alloc(length);let read=0;while(read<length){const part=await file.read(bytes,read,length-read,position+read);if(!part.bytesRead)throw new Error('加密文件不完整');read+=part.bytesRead;}return bytes;}
async function readHeader(file:Awaited<ReturnType<typeof open>>,key:Buffer,id:string,kind:string){
 const prefix=await exact(file,12,0);if(!prefix.subarray(0,8).equals(magic))throw new Error('加密文件格式无效');const length=prefix.readUInt32BE(8);if(length<1||length>4096)throw new Error('加密文件头无效');
 const raw=await exact(file,length,12);unseal(key,await exact(file,28,12+length),raw.toString('utf8'));
 const header=JSON.parse(raw.toString('utf8')) as Header;if(header.id!==id||header.kind!==kind||!Number.isSafeInteger(header.size)||header.size<0||header.chunkSize!==chunkSize)throw new Error('加密文件身份校验失败');
 const start=12+length+28,expected=start+header.size+Math.ceil(header.size/chunkSize)*28;if((await file.stat()).size!==expected)throw new Error('加密文件长度校验失败');return {header,start};
}
export async function encryptFile(source:string,target:string,master:Buffer,id:string,kind:string,progress:(bytes:number)=>void=()=>{},signal?:AbortSignal){
 const before=await lstat(source);if(!before.isFile()||before.isSymbolicLink())throw new Error('只支持加密普通文件，不支持符号链接');const input=await open(source,'r');let output:Awaited<ReturnType<typeof open>>;try{output=await open(target,'wx',0o600);}catch(error){await input.close();throw error;}const key=fileKey(master,id,kind);let ok=false;
 try{
  const current=await input.stat();if(current.size!==before.size||current.mtimeMs!==before.mtimeMs||current.ino!==before.ino)throw new Error('原文件已变化，请重试');const header:Header={id,kind,size:current.size,chunkSize},raw=Buffer.from(JSON.stringify(header)),prefix=Buffer.alloc(12);magic.copy(prefix);prefix.writeUInt32BE(raw.length,8);await writeAll(output,Buffer.concat([prefix,raw,seal(key,Buffer.alloc(0),raw.toString('utf8'))]));
  const hash=createHash('sha256');let offset=0,index=0;while(offset<header.size){signal?.throwIfAborted();const length=Math.min(chunkSize,header.size-offset),bytes=await exact(input,length,offset);hash.update(bytes);await writeAll(output,seal(key,bytes,`${id}:${kind}:${index}:${length}:${header.size}`));bytes.fill(0);offset+=length;index++;progress(offset);}
  const after=await input.stat(),pathAfter=await lstat(source);if(after.size!==current.size||after.mtimeMs!==current.mtimeMs||pathAfter.ino!==current.ino||pathAfter.size!==current.size||pathAfter.mtimeMs!==current.mtimeMs)throw new Error('加密期间原文件已变化，原件已保留');await output.sync();ok=true;return {size:header.size,sha256:hash.digest('hex'),mtimeMs:current.mtimeMs,ino:current.ino};
 }finally{key.fill(0);await input.close();await output.close();if(!ok)await unlink(target).catch(()=>{});}
}
export async function readEncryptedRange(fileName:string,master:Buffer,id:string,kind:string,offset:number,length:number){
 const input=await open(fileName,'r'),key=fileKey(master,id,kind);
 try{const {header,start}=await readHeader(input,key,id,kind);if(!Number.isSafeInteger(offset)||offset<0||offset>header.size||!Number.isSafeInteger(length)||length<1||length>1048576)throw new Error('读取范围无效');const end=Math.min(header.size,offset+length),pieces:Buffer[]=[];
  for(let index=Math.floor(offset/chunkSize);index*chunkSize<end;index++){const position=index*chunkSize,chunkLength=Math.min(chunkSize,header.size-position),sealed=await exact(input,chunkLength+28,start+index*(chunkSize+28)),plain=unseal(key,sealed,`${id}:${kind}:${index}:${chunkLength}:${header.size}`);pieces.push(Buffer.from(plain.subarray(Math.max(0,offset-position),Math.min(chunkLength,end-position))));plain.fill(0);}
  const bytes=Buffer.concat(pieces);for(const piece of pieces)piece.fill(0);return {bytes,size:header.size};
 }finally{key.fill(0);await input.close();}
}
// Sequential verification/restoration holds one authenticated input handle and
// derives its key once, instead of reopening the file for every 1 MiB chunk.
async function consumeEncryptedFile(source:string,master:Buffer,id:string,kind:string,consume:(bytes:Buffer,offset:number,size:number)=>Promise<void>|void,signal?:AbortSignal){
 signal?.throwIfAborted();const input=await open(source,'r'),key=fileKey(master,id,kind);
 try{const {header,start}=await readHeader(input,key,id,kind);let offset=0,index=0;
  while(offset<header.size){signal?.throwIfAborted();const length=Math.min(chunkSize,header.size-offset),sealed=await exact(input,length+28,start+index*(chunkSize+28));const plain=unseal(key,sealed,`${id}:${kind}:${index}:${length}:${header.size}`);
   try{await consume(plain,offset+length,header.size);}finally{plain.fill(0);}offset+=length;index++;
  }signal?.throwIfAborted();return header.size;
 }finally{key.fill(0);await input.close();}
}
export async function verifyEncryptedFile(file:string,master:Buffer,id:string,kind:string,signal?:AbortSignal){const hash=createHash('sha256');const size=await consumeEncryptedFile(file,master,id,kind,bytes=>{hash.update(bytes);},signal);return {size,sha256:hash.digest('hex')};}
export async function decryptFile(source:string,target:string,master:Buffer,id:string,kind:string,progress:(bytes:number)=>void=()=>{},signal?:AbortSignal,onCreate:()=>void=()=>{}){
 signal?.throwIfAborted();const output=await open(target,'wx',0o600);let ok=false;
 try{onCreate();const size=await consumeEncryptedFile(source,master,id,kind,async(bytes,offset)=>{await writeAll(output,bytes);progress(offset);},signal);if(!size)progress(0);await output.sync();ok=true;return size;}finally{await output.close();if(!ok)await unlink(target).catch(()=>{});}
}
