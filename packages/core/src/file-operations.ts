import { createHash } from 'node:crypto';
import { createReadStream, constants } from 'node:fs';
import { copyFile, link, unlink, mkdir, stat, lstat, readFile } from 'node:fs/promises';
import path from 'node:path';

export async function exists(file: string) { try { await stat(file); return true; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; } }
export async function hashFile(file: string,signal?:AbortSignal) {
  const hash = createHash('sha256');
  if(signal?.aborted)throw new Error('已取消，未执行');
  try{for await (const chunk of createReadStream(file,{signal})) hash.update(chunk);}catch(error){if(signal?.aborted)throw new Error('已取消，未执行');throw error;}
  return hash.digest('hex');
}
export type FileStamp={dev:number;ino:number;size:number;mtimeMs:number;ctimeMs:number};
export type VerifiedFile=FileStamp & {file:string;hash:string};
const sameStamp=(a:FileStamp,b:FileStamp,ctime=true)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&(!ctime||a.ctimeMs===b.ctimeMs);
// This receipt lives only within the current operation. It cannot turn an old
// indexed hash into proof that a file has just been read and verified.
export async function verifyFile(file:string,signal?:AbortSignal):Promise<VerifiedFile>{
 const before=await stat(file),hash=await hashFile(file,signal),after=await stat(file);
 if(!before.isFile()||!after.isFile()||!sameStamp(before,after))throw new Error('文件在校验过程中变化，已保留原文件');
 return {file:path.resolve(file),hash,dev:after.dev,ino:after.ino,size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs};
}
// Windows decoders and virus scanners can briefly deny unlink while releasing
// handles. Bound the wait, keep cancellation responsive, and recheck content
// before retrying the destructive step of a verified move.
export async function unlinkWithRetry(file:string,signal?:AbortSignal,beforeRetry?:()=>Promise<void>){
  for(let attempt=0;;attempt++){
    if(signal?.aborted)throw new Error('已取消，未执行');
    try{await unlink(file);return;}catch(error){
      if(attempt>=5 || !['EPERM','EBUSY','EACCES'].includes((error as NodeJS.ErrnoException).code??''))throw error;
      await new Promise<void>((resolve,reject)=>{
        const cancel=()=>{clearTimeout(timer);reject(new Error('已取消，未执行'));};
        const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},Math.min(320,40*2**attempt));
        signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
      });
      if(beforeRetry)await beforeRetry();
    }
  }
}
// A same-volume hard link points to the original bytes, so moving it does not
// require reading the entire file. Persist the link checkpoint before unlinking
// the source; copies still establish and persist a full checksum first.
export async function moveUnchanged(source:string,target:string,expected:FileStamp,checkpoint:(value:{linkedStamp?:FileStamp;sourceStamp?:FileStamp;sha256?:string})=>void,signal?:AbortSignal){
 if(path.resolve(source).toLocaleLowerCase()===path.resolve(target).toLocaleLowerCase())throw new Error('来源与目标相同');
 const checkSource=async()=>{const info=await lstat(source);if(!info.isFile()||!sameStamp(expected,info))throw new Error('文件在移动前变化，已保留原文件');return info;};
 await checkSource();if(signal?.aborted)throw new Error('已取消，未执行');
 await mkdir(path.dirname(target),{recursive:true});
 let created=false,linkedStamp:FileStamp|undefined;
 try{
  if(expected.ino)try{await link(source,target);created=true;}catch(error){if(!['EXDEV','EPERM','ENOTSUP','EOPNOTSUPP','ENOSYS'].includes((error as NodeJS.ErrnoException).code??''))throw error;}
  if(!created){
   await checkSource();const verified=await verifyFile(source,signal);checkpoint({sha256:verified.hash});
   return await moveExclusive(source,target,verified.hash,signal,verified);
  }
  const after=await lstat(source),linked=await lstat(target);
  if(!after.isFile()||!linked.isFile()||!sameStamp(expected,after,false)||!sameStamp(after,linked))throw new Error('文件在移动过程中变化，已保留原文件');
  const stamp:FileStamp={dev:after.dev,ino:after.ino,size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs};
  linkedStamp=stamp;
  const unchanged=async()=>{for(const file of [source,target]){const info=await lstat(file);if(!info.isFile()||!sameStamp(stamp,info))throw new Error('文件在移动过程中变化，已保留原文件');}};
  checkpoint({linkedStamp:stamp});await unchanged();
  await unlinkWithRetry(source,signal,unchanged);return {copied:false};
 }catch(error){if(created&&await exists(source)){
   const before=await lstat(source),unchanged=linkedStamp&&before.isFile()&&sameStamp(linkedStamp,before);
   await unlink(target).catch(()=>{});
   const after=await lstat(source);
   if(unchanged&&sameStamp(before,after,false)&&!await exists(target))checkpoint({sourceStamp:{dev:after.dev,ino:after.ino,size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs}});
  }throw error;}
}
// No overwrite, including when the destination appears after the initial check.
// Link/unlink is atomic on one volume; cross-volume copies are verified first.
export async function moveExclusive(source: string, target: string, expectedHash?: string,signal?:AbortSignal,verified?:VerifiedFile) {
  if (path.resolve(source).toLocaleLowerCase() === path.resolve(target).toLocaleLowerCase()) throw new Error('来源与目标相同');
  await mkdir(path.dirname(target), { recursive: true });
  let copied = false;let created=false;let reused:FileStamp|undefined;
  try {
  if(signal?.aborted)throw new Error('已取消，未执行');
  try {
    const before=verified&&verified.hash===expectedHash&&verified.file===path.resolve(source)?await stat(source):undefined;
    await link(source, target);created=true;
    if(before&&verified&&before.ino!==0&&sameStamp(before,verified)){
      const after=await stat(source),linked=await stat(target);
      // Hard links share the same bytes. Creating a link changes ctime, so
      // compare it before linking and retain the new stamp for the final guard.
      if(sameStamp(after,verified,false)&&sameStamp(after,linked))reused=after;
    }
  }
  catch (error) {
    if (!['EXDEV', 'EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
    const before = await stat(source);
    await copyFile(source, target, constants.COPYFILE_EXCL); copied = true;created=true;
    const after = await stat(source);
    if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || await hashFile(source,signal) !== await hashFile(target,signal)) {
      await unlink(target); throw new Error('文件在复制过程中变化，已保留原文件');
    }
  }
  if (expectedHash && !reused && (await hashFile(source,signal) !== expectedHash || copied && await hashFile(target,signal) !== expectedHash)) {
    await unlink(target).catch(() => {}); throw new Error('文件内容已变化，已保留原文件');
  }
  if(reused&&(!sameStamp(reused,await stat(source))||!sameStamp(reused,await stat(target))))throw new Error('文件在校验后变化，已保留原文件');
  if(signal?.aborted)throw new Error('已取消，未执行');
  try { await unlinkWithRetry(source,signal,async()=>{if(expectedHash && (await hashFile(source,signal)!==expectedHash || copied && await hashFile(target,signal)!==expectedHash))throw new Error('文件在等待释放期间变化，已保留原文件');}); }
  catch (error) { await unlink(target).catch(() => {}); throw error; }
  return { copied };
  }catch(error){if(created && await exists(source))await unlink(target).catch(()=>{});throw error;}
}
export async function copyExclusive(source: string, directory: string, name: string) {
  await mkdir(directory, { recursive: true });
  const parsed = path.parse(path.basename(name));
  for (let index = 0; index < 10000; index++) {
    const target = path.join(directory, `${parsed.name}${index ? ` (${index})` : ''}${parsed.ext}`);
    try { await copyFile(source, target, constants.COPYFILE_EXCL); return target; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  }
  throw new Error('重名文件过多，请选择另一个目录');
}
export async function directoryBytes(directory: string): Promise<number> {
  const { readdir } = await import('node:fs/promises');
  try {
    let bytes = 0;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) bytes += await directoryBytes(file);
      else if (entry.isFile()) bytes += (await stat(file)).size;
    }
    return bytes;
  } catch { return 0; }
}
