const uuid=/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/giu;
const identifierName=/(?:com\.apple\.quicktime\.content\.identifier|content\.identifier|ContentIdentifier|AssetIdentifier)/iu;
/** A random UUID or matching filename is not evidence of a Live Photo. */
export function photoLiveIdentifiers(bytes:Buffer):Set<string>{
 const result=new Set<string>(),text=bytes.toString('latin1');
 const named=/(?:com\.apple\.quicktime\.content\.identifier|content\.identifier|ContentIdentifier|AssetIdentifier)[\s\x00=:"'<>/.-]{1,80}([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/giu;
 for(const match of text.matchAll(named))result.add(match[1]!.toLowerCase());
 // Apple MakerNote tag 17 is the asset identifier. Offsets are relative to
 // the Apple iOS note, not the surrounding JPEG/HEIF container or EXIF TIFF.
 let start=bytes.indexOf('Apple iOS\0');
 while(start>=0){
  if(start+16<=bytes.length){const order=bytes.toString('ascii',start+12,start+14),read16=(at:number)=>order==='II'?bytes.readUInt16LE(at):bytes.readUInt16BE(at),read32=(at:number)=>order==='II'?bytes.readUInt32LE(at):bytes.readUInt32BE(at);
   if(order==='II'||order==='MM'){const count=read16(start+14);if(count<=512&&start+16+count*12<=bytes.length)for(let i=0;i<count;i++){const at=start+16+i*12;if(read16(at)!==17||read16(at+2)!==2)continue;const length=read32(at+4),offset=start+read32(at+8);if(length>=36&&length<=128&&offset>=start&&offset+length<=bytes.length){const value=bytes.toString('ascii',offset,offset+length).replace(/\0+$/u,'');if(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu.test(value))result.add(value.toLowerCase());}}}
  }
  start=bytes.indexOf('Apple iOS\0',start+10);
 }
 return result;
}
export function videoLiveIdentifiers(bytes:Buffer):Set<string>{const text=bytes.toString('latin1');return identifierName.test(text)?new Set((text.match(uuid)??[]).map(value=>value.toLowerCase())):new Set();}
