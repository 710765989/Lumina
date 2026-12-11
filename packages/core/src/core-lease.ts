import {mkdirSync,readFileSync,writeFileSync,rmSync,existsSync,readdirSync,rmdirSync,statSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {coreProcessStamps,type CoreProcessStamp} from './core-process.js';
// Both interactive core and offline rescue take the same per-database lease.
// A separate reaper directory serializes stale-owner recovery. Unknown files or
// malformed owners fail closed and are never recursively removed.
export function acquireCoreLease(database:string,inspect:typeof coreProcessStamps=coreProcessStamps){
 const directory=path.join(path.dirname(path.resolve(database)),'.lumina-core-lock'),reaper=directory+'.reaping',ownerFile=path.join(directory,'owner.json');mkdirSync(path.dirname(directory),{recursive:true});
 const alive=(pid:number)=>{if(!Number.isInteger(pid)||pid<1)return true;try{process.kill(pid,0);return true;}catch(error){return (error as NodeJS.ErrnoException).code!=='ESRCH';}};
 const read=()=>{try{const owner=JSON.parse(readFileSync(ownerFile,'utf8')) as {pid:number;token:string;identity?:string};if(!Number.isSafeInteger(owner.pid)||owner.pid<1||typeof owner.token!=='string'||!owner.token||owner.identity!==undefined&&(typeof owner.identity!=='string'||!/^windows:\d+$|^linux:[a-f0-9-]+:\d+$/u.test(owner.identity)))throw Error();return owner;}catch{throw new Error('核心锁状态不完整，请确认软件已关闭并保留现场后重试');}};
 let own:CoreProcessStamp|undefined;
 const occupied=(owner:ReturnType<typeof read>)=>{if(!alive(owner.pid))return false;const stamps=inspect([process.pid,owner.pid]);own=stamps.get(process.pid);const observed=stamps.get(owner.pid);if(!observed)return true;if(owner.identity)return owner.identity===observed.identity;
  // Old versions wrote only PID/token. A process born after the lock was
  // written cannot be its owner. Leave a tolerance for timestamp rounding.
  return !(observed.startedAtMs!==undefined&&observed.startedAtMs>statSync(ownerFile).mtimeMs+2000);
 };
 function create(){if(existsSync(reaper))throw new Error('另一进程正在恢复核心锁，请稍后重试');try{mkdirSync(directory);return true;}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;return false;}}
 if(!create()){
  const previous=read();if(occupied(previous))throw new Error('图库正在被其他 Lumina 进程使用，请先关闭另一个 Lumina 窗口后重试。');
  try{mkdirSync(reaper);}catch{throw new Error('另一进程正在恢复核心锁，请稍后重试');}
  try{const current=read();if(current.token!==previous.token||occupied(current))throw new Error('核心锁已变化，请重试');if(readdirSync(directory).some(name=>name!=='owner.json'))throw new Error('核心锁目录包含未知文件，未执行清理');rmSync(ownerFile);rmdirSync(directory);mkdirSync(directory);}finally{rmdirSync(reaper);}
 }
 own??=inspect([process.pid]).get(process.pid);
 const token=randomUUID();writeFileSync(ownerFile,JSON.stringify({pid:process.pid,token,...own?{identity:own.identity}:{}}),{flag:'wx',mode:0o600});let released=false;
 return ()=>{if(released)return;released=true;try{if(read().token!==token)return;rmSync(ownerFile);rmdirSync(directory);}catch{/* A foreign or unknown lock is not ours to remove. */}};
}
