// Disposable localhost fixture. Never opens a real user database or scans a root.
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import {openDatabase,createAlbum,addMediaToAlbum,setMediaTags,hideMedia,setAlbumParent,setTagParents,createTag,addTagToMedia} from '@lumina/storage';
import {LibraryService} from '@lumina/core';
async function main(){
 const root=process.cwd(),workspace=path.resolve(root,'../../..'),audit=path.join(workspace,'output/audit/m4-lan-view-20261210'),qa=path.join(workspace,'tmp/qa');await mkdir(audit,{recursive:true});await mkdir(qa,{recursive:true});const directory=await mkdtemp(path.join(qa,'lan-mobile-'));
 const db=openDatabase(path.join(directory,'library.db')),service=new LibraryService(db,path.join(directory,'cache'),{mobileAssetRoot:path.join(root,'apps/desktop/dist/mobile')});const album=createAlbum(db,'周末拾光'),folder=createAlbum(db,'旅行日记'),child=createAlbum(db,'海边 · 冬日');setAlbumParent(db,child.id,folder.id);
 const parent=createTag(db,'风景'),leaf=createTag(db,'海边');setTagParents(db,leaf,[parent]);
 for(let i=0;i<82;i++){
  const id='qa-'+i,file=path.join(directory,`${String(i).padStart(3,'0')}-周末照片.jpg`),width=400+i%3*100,height=300;
  const colors=['#d8a36f','#789b9b','#7f9db5','#b1b78d','#c49b9a','#83a9a3'];const svg=Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${colors[i%colors.length]}"/><circle cx="${100+i%5*35}" cy="90" r="36" fill="#f8e6c4"/><path d="M0 300 110 125 230 260 330 170 500 300Z" fill="#425b64" opacity=".6"/><path d="M0 300 170 220 310 280 500 210 500 300Z" fill="#334e59" opacity=".5"/><text x="25" y="275" fill="#fff" font-family="sans-serif" font-size="20">LUMINA / ${String(i+1).padStart(2,'0')}</text></svg>`);
  const bytes=await sharp(svg).jpeg().toBuffer();await writeFile(file,bytes);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,captured_at_ms,fingerprint) VALUES(?,?,?,'photo',?,?,?,?)").run(id,file,path.basename(file),bytes.length,Date.now()-i*86400000,Date.now()-i*86400000,'fp-'+i);db.prepare('INSERT INTO media_details(media_id,metadata_json) VALUES(?,?)').run(id,JSON.stringify({width,height}));addMediaToAlbum(db,i<20?child.id:album.id,[id]);addTagToMedia(db,id,'海边',[parent,leaf]);
 }
 hideMedia(db,'qa-81');
 const clip=path.join(directory,'片刻.mp4');await new Promise<void>((resolve,reject)=>{const child=spawn(ffmpeg!,['-v','error','-f','lavfi','-i','color=c=0x789b9b:s=320x240:d=2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',clip],{windowsHide:true});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('qa clip failed')));}).catch(()=>{});
 try{const bytes=await readFile(clip);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('qa-video',?,'片刻.mp4','video',?,?,'video')").run(clip,bytes.length,Date.now()+1000);addMediaToAlbum(db,album.id,['qa-video']);}catch{}
 const state=await service.lan.start('127.0.0.1',0);const pair=service.lan.pair('local');await writeFile(path.join(audit,'qa-endpoint.json'),JSON.stringify({url:state.url,code:pair.pairing?.code,directory,pid:process.pid}));console.log(JSON.stringify({url:state.url,code:pair.pairing?.code,directory}));
 const stop=()=>{service.close();db.close();process.exit(0);};process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
void main();
