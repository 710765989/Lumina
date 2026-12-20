import {crc32} from 'node:zlib';
import type {FileHandle} from 'node:fs/promises';
import path from 'node:path';

// ZIP STORE with data descriptors. The two originals are read once, with
// backpressure from the HTTP response and no temporary copies on disk.
type Source={file:string;handle:FileHandle;size:number};
export function liveArchive(photo:Source,video:Source){
 const entries=[photo,video].map(source=>({...source,name:Buffer.from(path.basename(source.file))}));
 const length=22+entries.reduce((sum,entry)=>sum+30+16+46+entry.name.length*2+entry.size,0);
 if(!Number.isSafeInteger(length)||length>=0xffffffff||entries.some(e=>e.size<=0||e.name.length>65535))return null;
 async function* chunks(){
  const directory:Buffer[]=[];
  let offset=0;
  for(const {name,handle,size} of entries){
   const header=Buffer.alloc(30);
   header.writeUInt32LE(0x04034b50);
   header.writeUInt16LE(20,4);
   header.writeUInt16LE(0x808,6); // UTF-8 and trailing CRC/size
   header.writeUInt16LE(0x21,12); // 1980-01-01
   header.writeUInt16LE(name.length,26);
   yield header;yield name;
   let checksum=0,read=0;
   for await(const chunk of handle.createReadStream({start:0,end:size-1,autoClose:false})){
    read+=chunk.length;checksum=crc32(chunk,checksum);yield chunk;
   }
   if(read!==size)throw Error('实况文件在下载期间发生变化');
   const descriptor=Buffer.alloc(16);
   descriptor.writeUInt32LE(0x08074b50);
   descriptor.writeUInt32LE(checksum,4);
   descriptor.writeUInt32LE(size,8);
   descriptor.writeUInt32LE(size,12);
   yield descriptor;
   const central=Buffer.alloc(46);
   central.writeUInt32LE(0x02014b50);
   central.writeUInt16LE(20,4);
   header.copy(central,6,4,30);
   descriptor.copy(central,16,4,16);
   central.writeUInt32LE(offset,42);
   directory.push(central,name);
   offset+=header.length+name.length+size+descriptor.length;
  }
  const index=Buffer.concat(directory),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(2,8);end.writeUInt16LE(2,10);
  end.writeUInt32LE(index.length,12);end.writeUInt32LE(offset,16);
  yield index;yield end;
 }
 return {length,chunks};
}
