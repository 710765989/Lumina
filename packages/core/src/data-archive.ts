import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,writeFile,rename,lstat,readdir,unlink,rmdir,open} from 'node:fs/promises';

export async function digestFile(file:string){const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');}
export async function readJson(file:string,max=1024*1024){const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>max)throw new Error('档案文件无效或过大');return JSON.parse(await readFile(file,'utf8'));}
export async function durableJson(file:string,value:unknown){const temp=file+'.'+randomUUID()+'.tmp';const out=await open(temp,'wx');try{await out.writeFile(JSON.stringify(value,null,2));await out.sync();}finally{await out.close();}try{await rename(temp,file);}catch(error){await unlink(temp).catch(()=>{});throw error;}}
export function absoluteDirectory(value:string){if(!path.isAbsolute(value))throw new Error('请选择完整的目录路径');return path.resolve(value);}
export function insideDirectory(file:string,root:string){const relative=path.relative(root,file);return relative===''||relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);}
export async function newArchive(parent:string,name:string){
 parent=absoluteDirectory(parent);await mkdir(parent,{recursive:true});
 const directory=path.join(parent,`${name}-${randomUUID()}`);await mkdir(directory);return directory;
}
export async function verifyFile(directory:string,name:string,expected:{bytes:number;sha256:string}){
 const file=path.join(directory,name),info=await lstat(file);
 if(info.isSymbolicLink()||!info.isFile()||info.size!==expected.bytes||!/^[a-f0-9]{64}$/u.test(expected.sha256)||await digestFile(file)!==expected.sha256)throw new Error('档案校验失败，文件可能损坏或已被修改');
 return file;
}
// Only remove an archive we created, and only if it still contains exactly the
// expected regular files. Extra user files make it ineligible for retention.
export async function removeOwnedArchive(directory:string,id:string,format:string,names:string[]){
 const info=await lstat(directory);if(info.isSymbolicLink()||!info.isDirectory())return false;
 const manifest=await readJson(path.join(directory,'manifest.json'));
 if(manifest.id!==id||manifest.format!==format)return false;
 const entries=await readdir(directory,{withFileTypes:true});
 if(entries.length!==names.length||entries.some(entry=>!entry.isFile()||entry.isSymbolicLink()||!names.includes(entry.name)))return false;
 for(const name of names)await unlink(path.join(directory,name));await rmdir(directory);return true;
}
export async function abandonArchive(directory:string,names:string[]){for(const name of names)await unlink(path.join(directory,name)).catch(()=>{});await rmdir(directory).catch(()=>{});}
