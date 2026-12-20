import {randomUUID} from 'node:crypto';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {mkdtemp,mkdir,writeFile,rm,stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {request as httpRequest} from 'node:http';
import sharp from 'sharp';
import {addMediaToAlbum,createAlbum,createTag,setMediaTags,hideMedia,openDatabase,type LuminaDatabase} from '@lumina/storage';
import {appVersion,rolePresets,type LanStatus} from '@lumina/contracts';
import {probeVideoMetadata,runFfmpeg} from './thumbnail.js';
import {LibraryService} from './service.js';
import {privateIPv4,byteRange} from './lan-sharing.js';
let root:string,db:LuminaDatabase,service:LibraryService,url:string,admin:string;
const command=(input:unknown)=>service.handle(input) as Promise<any>;
const request=(route:string,options:RequestInit={},cookie='')=>fetch(url+route,{...options,headers:{...['POST','PATCH'].includes(options.method??'')?{Origin:url,'Content-Type':'application/json'}:{},...cookie?{Cookie:cookie}:{},...options.headers}});
async function pair(accountId=admin){const state=await command({type:'lan.pair',accountId}) as LanStatus;const response=await request('/api/pair',{method:'POST',body:JSON.stringify({code:state.pairing!.code,name:'隔离手机'})});expect(response.status).toBe(200);return response.headers.get('set-cookie')!.split(';')[0]!;}
beforeEach(async()=>{
 root=await mkdtemp(path.join(os.tmpdir(),'lumina-lan-'));const assets=path.join(root,'mobile');await mkdir(assets);await writeFile(path.join(assets,'index.html'),'<html>Lumina mobile</html>');await writeFile(path.join(assets,'app.js'),'console.log("mobile")');
 db=openDatabase(path.join(root,'library.db'));service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:assets});
 const bytes=await sharp({create:{width:64,height:48,channels:3,background:'#4b7aba'}}).jpeg().toBuffer();
 for(let i=1;i<=4;i++){const file=path.join(root,`photo-${i}.jpg`);await writeFile(file,bytes);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,? ,?)").run('m'+i,file,path.basename(file),bytes.length,i,'fp'+i);}
 admin=(await command({type:'security.setup',username:'admin',password:'test-password-123'})).user.id;
 for(let attempt=0;attempt<10;attempt++){url=(await service.lan.start('127.0.0.1',0)).url!;try{await request('/');break;}catch(error){if((error as any).cause?.message!=='bad port')throw error;service.lan.close();if(attempt===9)throw error;}}
});
afterEach(async()=>{service.close();if(db.open)db.close();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});});
it('pairs once using an HttpOnly session without changing desktop login, and redacts filesystem data',async()=>{
 expect((await request('/')).status).toBe(200);expect((await request('/api/media')).status).toBe(401);const cookie=await pair();
 expect((await command({type:'lan.status'})).pairing).toBeNull();expect((await command({type:'security.status'})).user.id).toBe(admin);
 const result=await request('/api/media',{},cookie),body=await result.json();expect(body.items).toHaveLength(4);expect(body.items[0]).toMatchObject({id:'m4',name:'photo-4.jpg'});expect(JSON.stringify(body)).not.toContain(root);expect(JSON.stringify(body)).not.toMatch(/fingerprint|absolutePath|metadata|windowsHidden/);
 const stale=await request('/api/pair',{method:'POST',body:JSON.stringify({code:'000000'})});expect(stale.status).toBe(401);expect(result.headers.get('cache-control')).toBe('no-store');
});
it('lets an authenticated phone view and rename its own device label',async()=>{
 const cookie=await pair(),before=await (await request('/api/session',{},cookie)).json();
 expect(before.deviceName).toBe('隔离手机');
 const renamed=await request('/api/session',{method:'PATCH',body:JSON.stringify({deviceName:'家庭平板'})},cookie);
 expect(renamed.status).toBe(200);expect(await renamed.json()).toEqual({deviceName:'家庭平板'});
 const current=await request('/api/session',{},cookie);expect(await current.json()).toMatchObject({deviceName:'家庭平板'});
 expect((await command({type:'lan.status'})).devices[0].name).toBe('家庭平板');
 expect((await request('/api/session',{method:'PATCH',body:JSON.stringify({deviceName:' '})},cookie)).status).toBe(400);
});
it('checks connectivity without login, media reads or task generation and preserves origin checks',async()=>{
 const before=db.prepare('SELECT COUNT(*) AS n FROM tasks').get();
 const response=await request('/api/ping');expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true});expect(response.headers.get('cache-control')).toBe('no-store');
 expect((await request('/api/ping',{headers:{Origin:'http://attacker.test'}})).status).toBe(403);expect(db.prepare('SELECT COUNT(*) AS n FROM tasks').get()).toEqual(before);
});
it('serves only named install assets without exposing account, library or filesystem data',async()=>{
 const assets=path.join(root,'mobile');await mkdir(path.join(assets,'icons'));await writeFile(path.join(assets,'manifest.webmanifest'),JSON.stringify({id:'/',name:'Lumina',start_url:'/',display:'standalone'}));await writeFile(path.join(assets,'icons/app-192.png'),await sharp({create:{width:192,height:192,channels:3,background:'blue'}}).png().toBuffer());
 const manifest=await request('/manifest.webmanifest');expect(manifest.status).toBe(200);expect(manifest.headers.get('content-type')).toContain('application/manifest+json');expect(manifest.headers.get('content-security-policy')).toContain("manifest-src 'self'");expect(await manifest.json()).toMatchObject({name:'Lumina',start_url:'/'});
 const icon=await request('/icons/app-192.png');expect(icon.headers.get('content-type')).toBe('image/png');expect((await sharp(Buffer.from(await icon.arrayBuffer())).metadata()).width).toBe(192);
 for(const route of ['/icons/library.db','/icons/../../library.db','/data/lumina.db','/private.webmanifest'])expect((await request(route)).status).not.toBe(200);
 expect((await request('/api/media')).status).toBe(401);
});
it('shares PC thumbnail bytes without changing their cache file',async()=>{
 const cached=await command({type:'media.thumbnail',id:'m1'}),before=await stat(cached.cachePath),cookie=await pair();
 const response=await request('/api/media/m1/thumbnail',{},cookie);expect(response.status).toBe(200);expect((await response.arrayBuffer()).byteLength).toBe(before.size);expect((await stat(cached.cachePath)).mtimeMs).toBe(before.mtimeMs);
 expect((await command({type:'media.thumbnail',id:'m1'})).cachePath).toBe(cached.cachePath);
});
it('streams paired and embedded Live Photos with slice-relative ranges and hides inaccessible companions',async()=>{
 const movie=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypisom0000000000000000'),Buffer.alloc(128,7)]),file=path.join(root,'photo-1.mov');await writeFile(file,movie);
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('live-video',?,'photo-1.mov','video',?,1,'lv')").run(file,movie.length);db.prepare('INSERT INTO media_details(media_id,metadata_json) VALUES(?,?)').run('live-video',JSON.stringify({duration:3}));
 const head=Buffer.from(`<x:xmpmeta GCamera:MicroVideoOffset="${movie.length}"/>`);await writeFile(path.join(root,'photo-2.jpg'),Buffer.concat([head,movie]));
 await writeFile(path.join(root,'photo-1.jpg'),Buffer.from('content.identifier 12345678-1234-1234-1234-123456789abc'));db.prepare("UPDATE media_details SET metadata_json=? WHERE media_id='live-video'").run(JSON.stringify({duration:3,livePhotoIdentifier:'12345678-1234-1234-1234-123456789abc'}));
 const cookie=await pair();
 for(const id of ['m1','m2']){expect(await (await request(`/api/media/${id}/live-info`,{},cookie)).json()).toEqual(id==='m1'?{live:true,companionId:'live-video'}:{live:true});const range=await request(`/api/media/${id}/live`,{headers:{Range:'bytes=4-11'}},cookie);expect(range.status).toBe(206);expect(range.headers.get('content-type')).toBe('video/mp4');expect(range.headers.get('content-range')).toBe(`bytes 4-11/${movie.length}`);expect(Buffer.from(await range.arrayBuffer())).toEqual(movie.subarray(4,12));const full=await request(`/api/media/${id}/live`,{},cookie);expect(Buffer.from(await full.arrayBuffer())).toEqual(movie);}
 hideMedia(db,'live-video');expect(await (await request('/api/media/m1/live-info',{},cookie)).json()).toEqual({live:false});expect((await request('/api/media/m1/live',{},cookie)).status).toBe(404);
 hideMedia(db,'m2');expect((await request('/api/media/m2/live',{},cookie)).status).toBe(404);
});
it('streams a tail-identified JPG/MP4 pair on mobile and rechecks companion visibility',async()=>{
 const tag=Buffer.from('vivo{"com.android.camera.livephoto":"1700000000123456ab8900000000"}');
 const photo=path.join(root,'photo-1.jpg'),video=path.join(root,'photo-1.mp4');
 await writeFile(photo,Buffer.concat([Buffer.alloc(2100000),tag]));
 await writeFile(video,Buffer.concat([Buffer.from('0000ftypmp42'),tag]));
 const p=await stat(photo),v=await stat(video);
 db.prepare("UPDATE media SET size_bytes=?,modified_at_ms=? WHERE id='m1'").run(p.size,p.mtimeMs);
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('sidecar',?,'photo-1.mp4','video',?,?,'android')").run(video,v.size,v.mtimeMs);
 db.prepare("INSERT INTO media_details(media_id,metadata_json) VALUES('sidecar',?)").run(JSON.stringify({duration:1.93}));
 const cookie=await pair(),info=async()=> (await request('/api/media/m1/live-info',{},cookie)).json();
 expect(await info()).toEqual({live:true,companionId:'sidecar'});
 const clip=await request('/api/media/m1/live',{headers:{Range:'bytes=4-11'}},cookie);
 expect(clip.status).toBe(206);expect(await clip.text()).toBe('ftypmp42');
 expect((await (await request('/api/media',{},cookie)).json()).items.map((item:any)=>item.id)).not.toContain('sidecar');
 hideMedia(db,'sidecar');expect(await info()).toEqual({live:false});
 expect((await request('/api/media/m1/live',{},cookie)).status).toBe(404);
});
it('collapses a paired clip before paging only if its photo belongs to the same allowed search scope',async()=>{
 const file=path.join(root,'photo-1.mov');db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('live-video',?,'photo-1.mov','video',100,20,'lv')").run(file);db.prepare("INSERT INTO media_details(media_id,metadata_json) VALUES('live-video','{\"duration\":3}')").run();
 await writeFile(path.join(root,'photo-1.jpg'),Buffer.from('content.identifier 12345678-1234-1234-1234-123456789abc'));await writeFile(file,Buffer.from('content.identifier 12345678-1234-1234-1234-123456789abc'));await service.livePhotos.read('m1');
 const cookie=await pair(),ids=async(route:string)=>(await (await request(route,{},cookie)).json()).items.map((row:any)=>row.id);
 expect(await ids('/api/media')).not.toContain('live-video');expect(await ids('/api/media?kind=video')).toEqual(['live-video']);
 const album=createAlbum(db,'只有视频');addMediaToAlbum(db,album.id,['live-video']);expect(await ids('/api/media?albumId='+album.id)).toEqual(['live-video']);
 hideMedia(db,'m1');expect(await ids('/api/media')).toContain('live-video');
});
it('reports only an authorized renamed companion so the mobile list can merge it without another scan',async()=>{
 const identifier='12345678-1234-1234-1234-123456789abc',file=path.join(root,'renamed-clip.mov');
 await writeFile(path.join(root,'photo-1.jpg'),Buffer.from('content.identifier '+identifier));await writeFile(file,Buffer.from('video content.identifier '+identifier));
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('renamed-video',?,'renamed-clip.mov','video',100,20,'renamed')").run(file);
 db.prepare("INSERT INTO media_details(media_id,metadata_json) VALUES('renamed-video','{\"duration\":3}')").run();
 const cookie=await pair();expect(await (await request('/api/media/m1/live-info',{},cookie)).json()).toEqual({live:true,companionId:'renamed-video'});
 hideMedia(db,'renamed-video');expect(await (await request('/api/media/m1/live-info',{},cookie)).json()).toEqual({live:false});
});
it('invalidates warmed mobile catalogs after tag and album changes without reauthentication',async()=>{
 const cookie=await pair();expect((await (await request('/api/albums',{},cookie)).json()).items).toEqual([]);expect((await (await request('/api/tags',{},cookie)).json()).items).toEqual([]);
 const album=createAlbum(db,'新相册');addMediaToAlbum(db,album.id,['m1']);setMediaTags(db,'m1',['新标签']);
 expect((await (await request('/api/albums',{},cookie)).json()).items.map((row:any)=>row.id)).toContain(album.id);
 expect((await (await request('/api/tags',{},cookie)).json()).items.map((row:any)=>row.name)).toContain('新标签');
 hideMedia(db,'m1');expect((await (await request('/api/albums',{},cookie)).json()).items).toEqual([]);expect((await (await request('/api/tags',{},cookie)).json()).items).toEqual([]);
});
it('restricts all lists, details, thumbnails, album paths and tags to the paired account',async()=>{
 const allowed=createAlbum(db,'授权相册'),blocked=createAlbum(db,'未授权相册');addMediaToAlbum(db,allowed.id,['m1']);addMediaToAlbum(db,blocked.id,['m2']);setMediaTags(db,'m1',['可见标签']);setMediaTags(db,'m2',['不可见标签']);
 const user=await command({type:'security.create',username:'phone',password:'test-password-123',albumAccessMode:'selected'});
 await command({type:'security.update',id:user.id,displayName:'手机访客',enabled:true,role:'member',permissions:rolePresets.guest,albumAccessMode:'selected',albumRules:[{albumId:allowed.id,view:true,export:false}]});const cookie=await pair(user.id);
 expect((await (await request('/api/media',{},cookie)).json()).items.map((row:any)=>row.id)).toEqual(['m1']);
 const albums=await (await request('/api/albums',{},cookie)).json();expect(albums.items.map((row:any)=>row.id)).toEqual([allowed.id]);expect(JSON.stringify(albums)).not.toContain(root);
 expect((await (await request('/api/tags',{},cookie)).json()).items.map((row:any)=>row.name)).toEqual(['可见标签']);
 for(const route of ['/api/media/m2/details','/api/media/m2/thumbnail','/api/media/m2/preview'])expect((await request(route,{},cookie)).status).toBe(404);
 expect((await request('/api/media/m1/thumbnail',{},cookie)).headers.get('content-type')).toBe('image/jpeg');expect((await command({type:'security.status'})).user.id).toBe(admin);
});
it('signs into the selected local account directly on mobile without changing the desktop session',async()=>{
 const allowed=createAlbum(db,'账号允许相册'),blocked=createAlbum(db,'账号禁止相册');addMediaToAlbum(db,allowed.id,['m1']);addMediaToAlbum(db,blocked.id,['m2']);
 const user=await command({type:'security.create',username:'mobile-user',password:'test-password-123',albumAccessMode:'selected'});await command({type:'security.update',id:user.id,displayName:'手机账号',enabled:true,role:'member',permissions:rolePresets.guest,albumAccessMode:'selected',albumRules:[{albumId:allowed.id,view:true,export:false}]});
 const response=await request('/api/login',{method:'POST',body:JSON.stringify({username:'mobile-user',password:'test-password-123',name:'直接登录手机'})});expect(response.status).toBe(200);const cookie=response.headers.get('set-cookie')!.split(';')[0]!;
 expect(await response.json()).toMatchObject({accountName:'手机账号'});expect((await (await request('/api/media',{},cookie)).json()).items.map((row:any)=>row.id)).toEqual(['m1']);expect((await command({type:'security.status'})).user.id).toBe(admin);
 await expect(command({type:'security.login',username:'mobile-user',password:'wrong-password'})).rejects.toThrow('账号或密码');const bad=await request('/api/login',{method:'POST',body:JSON.stringify({username:'mobile-user',password:'wrong-password'})});expect(bad.status).toBe(401);expect((await bad.json()).error).toBe('账号或密码错误，或账号已停用');
 expect(JSON.stringify(db.prepare('SELECT detail_json FROM security_audit').all())).not.toContain('test-password-123');await command({type:'security.update',id:user.id,displayName:'手机账号',enabled:true,role:'member',permissions:rolePresets.guest,albumAccessMode:'selected',albumRules:[]});expect((await request('/api/session',{},cookie)).status).toBe(401);
   for(let i=0;i<2;i++)await expect(request('/api/login',{method:'POST',body:JSON.stringify({username:'mobile-user',password:'incorrect-password'})})).resolves.toMatchObject({status:401});await expect(request('/api/login',{method:'POST',body:JSON.stringify({username:'mobile-user',password:'incorrect-password'})})).resolves.toMatchObject({status:401});await expect(request('/api/login',{method:'POST',body:JSON.stringify({username:'mobile-user',password:'test-password-123'})})).resolves.toMatchObject({status:429});
});
it('rejects stale authentication and serializes mobile password checks',async()=>{
 const pending=service.security.authenticateLan('admin','test-password-123');
 await expect(service.security.authenticateLan('admin','test-password-123')).rejects.toThrow('正在处理中');
 db.prepare('UPDATE accounts SET auth_version=auth_version+1 WHERE id=?').run(admin);
 await expect(pending).rejects.toThrow('账号或密码错误');
 expect((await request('/api/login',{method:'POST',body:JSON.stringify({username:'admin',password:'test-password-123'})})).status).toBe(200);
});
it('limits paired and signed-in phones to the same eight device slots and releases slots on logout',async()=>{
 const cookies:string[]=[];
 for(let i=0;i<8;i++){const response=await request('/api/login',{method:'POST',body:JSON.stringify({username:'admin',password:'test-password-123'})});expect(response.status).toBe(200);cookies.push(response.headers.get('set-cookie')!.split(';')[0]!);}
 expect((await request('/api/login',{method:'POST',body:JSON.stringify({username:'admin',password:'test-password-123'})})).status).toBe(409);
 const state=await command({type:'lan.pair',accountId:admin});expect((await request('/api/pair',{method:'POST',body:JSON.stringify({code:state.pairing.code})})).status).toBe(409);
 expect((await request('/api/logout',{method:'POST'},cookies[0])).status).toBe(200);
 expect((await request('/api/pair',{method:'POST',body:JSON.stringify({code:state.pairing.code})})).status).toBe(200);
});
it('excludes manually hidden, hidden-tag, encrypted and disabled media even for an administrator grant',async()=>{
 hideMedia(db,'m2');setMediaTags(db,'m3',['隐藏标签']);const tag=(db.prepare("SELECT id FROM tags WHERE name='隐藏标签'").get() as {id:string}).id;db.prepare('UPDATE tag_options SET blocked=1 WHERE tag_id=?').run(tag);db.prepare("INSERT INTO vault_items(id,source_media_id,source_path_hash,metadata,state) VALUES('v','m4','unused','unused','importing')").run();
 const cookie=await pair();expect((await (await request('/api/media',{},cookie)).json()).items.map((row:any)=>row.id)).toEqual(['m1']);
 for(const id of ['m2','m3','m4'])expect((await request(`/api/media/${id}/preview`,{},cookie)).status).toBe(404);
 hideMedia(db,'m1');expect((await request('/api/media/m1/thumbnail',{},cookie)).status).toBe(404);expect((await (await request('/api/media',{},cookie)).json()).items).toEqual([]);
});
it('blocks foreign origins, forged hosts, arbitrary commands, traversal and unbounded searches',async()=>{
 const cookie=await pair();const forged=await new Promise<number>(resolve=>{httpRequest(url+'/api/media',{headers:{Host:'attacker.test',Cookie:cookie}},response=>{response.resume();resolve(response.statusCode!);}).end();});expect(forged).toBe(403);
 expect((await request('/api/logout',{method:'POST',headers:{Origin:'http://attacker.test'}},cookie)).status).toBe(403);
 for(const route of ['/api/media?includeHidden=true','/api/media?offset=-1','/api/media?offset=10000001','/api/media?tagPath=invalid'])expect((await request(route,{},cookie)).status).toBe(400);
 expect((await request('/api/command',{method:'POST',body:JSON.stringify({type:'media.remove',id:'m1'})},cookie)).status).toBe(405);
 expect((await request('/library.db',{},cookie)).status).toBe(404);const original=await request('/api/media/m1/original',{},cookie);expect(original.status).toBe(200);expect(original.headers.get('content-disposition')).toContain('attachment');expect((await original.arrayBuffer()).byteLength).toBeGreaterThan(0);expect(db.prepare("SELECT 1 FROM media WHERE id='m1'").get()).toBeTruthy();
});
it('expires a pairing code after five failures and invalidates devices on revoke, policy change and restart',async()=>{
 const state=await command({type:'lan.pair',accountId:admin});const wrong=state.pairing.code==='000000'?'111111':'000000';for(let i=0;i<5;i++)expect((await request('/api/pair',{method:'POST',body:JSON.stringify({code:wrong})})).status).toBe(401);
 expect((await request('/api/pair',{method:'POST',body:JSON.stringify({code:state.pairing.code})})).status).toBe(401);
 const cookie=await pair();const device=(await command({type:'lan.status'})).devices[0];await command({type:'lan.revoke',id:device.id});expect((await request('/api/session',{},cookie)).status).toBe(401);
 const second=await pair();db.prepare('UPDATE accounts SET policy_version=policy_version+1 WHERE id=?').run(admin);expect((await request('/api/session',{},second)).status).toBe(401);
 const third=await pair();service.lan.close();url=(await service.lan.start('127.0.0.1',0)).url!;expect((await request('/api/session',{},third)).status).toBe(401);
});
it('streams photos and video byte ranges, handles HEAD and rejects unsupported formats without transcodes',async()=>{
 const file=path.join(root,'clip.mp4');await writeFile(file,Buffer.from('0123456789'));db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('video',?,'clip.mp4','video',10,1,'vf')").run(file);
 const cookie=await pair();const range=await request('/api/media/video/video',{headers:{Range:'bytes=2-5'}},cookie);expect(range.status).toBe(206);expect(range.headers.get('content-range')).toBe('bytes 2-5/10');expect(await range.text()).toBe('2345');
 const head=await request('/api/media/video/video',{method:'HEAD'},cookie);expect(head.headers.get('content-length')).toBe('10');expect(await head.text()).toBe('');expect((await request('/api/media/video/video',{headers:{Range:'bytes=99-100'}},cookie)).status).toBe(416);
 const photo=await request('/api/media/m1/preview',{},cookie);expect(photo.headers.get('content-type')).toBe('image/webp');expect((await photo.arrayBuffer()).byteLength).toBeGreaterThan(0);
 for(const [ext,type] of [['avi','video/x-msvideo'],['mkv','video/x-matroska']]){
  const file=path.join(root,'clip.'+ext);await writeFile(file,'0123456789');
  db.prepare("UPDATE media SET absolute_path=? WHERE id='video'").run(file);
  const result=await request('/api/media/video/video',{headers:{Range:'bytes=2-5'}},cookie);
  expect(result.status).toBe(206);expect(result.headers.get('content-type')).toBe(type);expect(await result.text()).toBe('2345');
 }
 db.prepare("UPDATE media SET absolute_path=? WHERE id='video'").run(path.join(root,'clip.unknown'));expect((await request('/api/media/video/video',{},cookie)).status).toBe(415);
 expect(db.prepare("SELECT 1 FROM tasks WHERE kind='video-preview'").get()).toBeUndefined();
});
it('reauthorizes conditional image reads and preserves source resolution only on explicit full preview',async()=>{
 await sharp({create:{width:4800,height:800,channels:3,background:'blue'}}).jpeg().toFile(path.join(root,'photo-1.jpg'));
 const cookie=await pair(),screen=await request('/api/media/m1/preview',{},cookie),etag=screen.headers.get('etag')!;expect((await sharp(Buffer.from(await screen.arrayBuffer())).metadata()).width).toBe(2048);
 const repeated=await request('/api/media/m1/preview',{headers:{'If-None-Match':etag}},cookie);expect(repeated.status).toBe(304);expect((await repeated.arrayBuffer()).byteLength).toBe(0);
 const full=await request('/api/media/m1/preview-full',{},cookie);expect(full.status).toBe(200);expect((await sharp(Buffer.from(await full.arrayBuffer())).metadata()).width).toBe(4800);
 hideMedia(db,'m1');expect((await request('/api/media/m1/preview',{headers:{'If-None-Match':etag}},cookie)).status).toBe(404);expect((await request('/api/media/m1/preview-full',{},cookie)).status).toBe(404);
});
it('returns the tag tree before computing counts and reports server processing time',async()=>{
 setMediaTags(db,'m1',['快速标签']);const cookie=await pair(),tree=await request('/api/tags?counts=0',{},cookie);expect(tree.headers.get('server-timing')).toMatch(/app;dur=/u);const item=(await tree.json()).items[0];expect(item.name).toBe('快速标签');expect(item.count).toBeUndefined();
 expect((await (await request('/api/tags?counts=1',{},cookie)).json()).items[0].count).toBe(1);expect((await request('/api/tags?counts=unknown',{},cookie)).status).toBe(400);
});
it('works without enabling desktop accounts and refuses local grants after account login is enabled',async()=>{
 await command({type:'security.disable',password:'test-password-123'});const cookie=await pair('local');expect((await request('/api/media',{},cookie)).status).toBe(200);expect((await command({type:'security.status'})).enabled).toBe(false);
 await command({type:'security.enable',username:'admin',password:'test-password-123'});expect((await request('/api/session',{},cookie)).status).toBe(401);
});
it('pages more than sixty records without rescanning and only the administrator can control LAN',async()=>{
 const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',1,1,?)");db.transaction(()=>{for(let i=0;i<127;i++)insert.run('bulk'+i,path.join(root,'bulk'+i+'.jpg'),'bulk'+i+'.jpg','bulk'+i);})();const cookie=await pair();const ids:string[]=[];for(const offset of [0,60,120]){const page=await (await request('/api/media?offset='+offset,{},cookie)).json();ids.push(...page.items.map((row:any)=>row.id));expect(page.hasMore).toBe(offset<120);expect(page.nextOffset).toBe(offset+page.items.length);}expect(ids).toHaveLength(131);expect(new Set(ids).size).toBe(131);expect(db.prepare("SELECT 1 FROM tasks WHERE kind='scan'").get()).toBeUndefined();
 await command({type:'security.create',username:'viewer',password:'test-password-123'});await command({type:'security.login',username:'viewer',password:'test-password-123'});await expect(command({type:'lan.status'})).rejects.toThrow('管理员');expect((await request('/api/session',{},cookie)).status).toBe(200);
});
it('parses single video byte ranges and accepts only private IPv4 peers',()=>{
 expect(byteRange('bytes=-3',10)).toEqual({start:7,end:9});expect(byteRange('bytes=4-',10)).toEqual({start:4,end:9});expect(()=>byteRange('bytes=0-1,3-4',10)).toThrow();expect(()=>byteRange('bytes=-0',10)).toThrow();
 for(const address of ['192.168.1.2','10.0.1.5','172.16.0.2','172.31.0.1','::ffff:127.0.0.1'])expect(privateIPv4(address)).toBe(true);
 for(const address of ['8.8.8.8','172.15.1.2','172.32.1.1','0.0.0.0','::1','192.168.1.999'])expect(privateIPv4(address)).toBe(false);
});

it('returns minimal PC version info only to an active authenticated session without listing or scanning',async()=>{
 expect((await request('/api/server-info')).status).toBe(401);const cookie=await pair(),before=db.prepare('SELECT COUNT(*) AS n FROM tasks').get();
 const response=await request('/api/server-info',{},cookie);expect(response.status).toBe(200);expect(await response.json()).toEqual({name:'Lumina',version:appVersion,access:'account-controlled'});expect(response.headers.get('cache-control')).toBe('no-store');expect(db.prepare('SELECT COUNT(*) AS n FROM tasks').get()).toEqual(before);
 await request('/api/logout',{method:'POST'},cookie);expect((await request('/api/server-info',{},cookie)).status).toBe(401);
});

it('prepares a shared compatible video only for authorized viewers and serves it without disclosing cache paths',async()=>{
 const video=path.join(root,'original.mp4'),cached=path.join(root,'compatible.mp4');await writeFile(video,'original');await writeFile(cached,'converted-video');db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('video',?,'original.mp4','video',8,1,'video-fp')").run(video);
 let finish!:(value:{cachePath:string})=>void;const prepare=vi.spyOn(service.organization.compatibility,'prepare').mockImplementation(()=>new Promise(resolve=>{finish=resolve;})),pause=vi.spyOn(service.organization.compatibility,'pause'),viewer=randomUUID(),viewer2=randomUUID();
 const body=(session:string,action='prepare')=>({method:'POST',body:JSON.stringify({session,action})});
 try{
  expect((await request('/api/media/video/playback',body(viewer))).status).toBe(401);expect(prepare).not.toHaveBeenCalled();const cookie=await pair(),cookie2=await pair();
  expect((await request('/api/media/video/playback',{...body(viewer),headers:{Origin:'http://attacker.test'}},cookie)).status).toBe(403);expect((await request('/api/media/video/playback',body('not-a-uuid'),cookie)).status).toBe(400);expect(prepare).not.toHaveBeenCalled();
  expect((await request('/api/media/video/playback',body(viewer),cookie)).status).toBe(200);await request('/api/media/video/playback',body(viewer),cookie);await request('/api/media/video/playback',body(viewer2),cookie2);expect(prepare).toHaveBeenCalledTimes(1);
  expect((await request('/api/media/video/playback-status?session='+viewer2,{},cookie)).status).toBe(404);await request('/api/media/video/playback',body(viewer,'pause'),cookie);expect(pause).not.toHaveBeenCalled();
  finish({cachePath:cached});let state:any;await vi.waitFor(async()=>{state=await (await request('/api/media/video/playback-status?session='+viewer2,{},cookie2)).json();expect(state.state).toBe('ready');},{timeout:3000,interval:20});expect(JSON.stringify(state)).not.toContain(root);expect(JSON.stringify(state)).not.toContain('cachePath');
  const range=await request('/api/media/video/playback?session='+viewer2,{headers:{Range:'bytes=2-5'}},cookie2);expect(range.status).toBe(206);expect(await range.text()).toBe('nver');expect(range.headers.get('content-type')).toBe('video/mp4');
  hideMedia(db,'video');service.lan.revalidate();expect((await request('/api/media/video/playback?session='+viewer2,{},cookie2)).status).toBe(404);
 }finally{prepare.mockRestore();pause.mockRestore();}
});

it('uses the desktop file-time default and identical explicit ordering through paginated mobile searches',async()=>{
 db.prepare('UPDATE media SET captured_at_ms=CASE id WHEN ? THEN 4000 WHEN ? THEN NULL WHEN ? THEN 2000 ELSE 1000 END').run('m1','m2','m3');
 db.prepare('UPDATE media SET size_bytes=CASE id WHEN ? THEN 30 WHEN ? THEN 10 WHEN ? THEN 40 ELSE 20 END').run('m1','m2','m3');
 const cookie=await pair(),ids=(data:any)=>data.items.map((row:any)=>row.id);
 expect(ids(await (await request('/api/media',{},cookie)).json())).toEqual(['m4','m3','m2','m1']);
 for(const sortBy of ['fileTime','capturedAt','name','size'])for(const sort of ['asc','desc']){
  const desktop=await command({type:'media.search',query:'',sortBy,sort,limit:1000});
  expect(ids(await (await request(`/api/media?sortBy=${sortBy}&sort=${sort}`,{},cookie)).json())).toEqual(desktop.map((row:any)=>row.id));
 }
 const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,captured_at_ms,fingerprint) VALUES(?,?,?,'photo',1,5,1,'fp')");
 db.transaction(()=>{for(let i=0;i<65;i++)insert.run('tie'+String(i).padStart(3,'0'),path.join(root,'not-read-'+i+'.jpg'),'tie.jpg');})();
 const expected=(await command({type:'media.search',query:'',sortBy:'fileTime',sort:'desc',limit:1000})).map((row:any)=>row.id),first=await (await request('/api/media',{},cookie)).json(),second=await (await request('/api/media?offset='+first.nextOffset,{},cookie)).json();
 expect([...ids(first),...ids(second)]).toEqual(expected);expect(new Set([...ids(first),...ids(second)]).size).toBe(expected.length);
 expect((await request('/api/media?sortBy=invalid',{},cookie)).status).toBe(400);
});

it('returns opaque file identities that join legacy Windows path aliases without joining independent copies',async()=>{
 const source=path.join(root,'movie.mp4'),other=path.join(root,'another','movie.mp4');
 const aliases=process.platform==='win32'?[source,source.toUpperCase(),source.replaceAll('\\','/'),path.toNamespacedPath(source)]:[source,other];
 const insert=db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'video',100,1,?)");
 for(const [i,file] of aliases.entries())insert.run('v'+i,file,'movie.mp4','fingerprint-'+i);
 if(process.platform==='win32')insert.run('independent',other,'movie.mp4','fingerprint-independent');
 const cookie=await pair(),response=await request('/api/media?kind=video',{},cookie),body=await response.json();
 expect(body.items).toHaveLength(aliases.length+(process.platform==='win32'?1:0));
 expect(body.items.every((v:any)=>/^[a-f0-9]{64}$/u.test(v.sourceKey))).toBe(true);
 expect(new Set(body.items.filter((v:any)=>v.id!=='independent').map((v:any)=>v.sourceKey)).size).toBe(process.platform==='win32'?1:2);
 if(process.platform==='win32')expect(body.items.find((v:any)=>v.id==='independent').sourceKey).not.toBe(body.items.find((v:any)=>v.id==='v0').sourceKey);
 expect(JSON.stringify(body)).not.toContain(root);
});

it('rewraps H.264 and converts only PCM audio, reuses a seekable MP4 and respects visibility',async()=>{
 const source=path.join(root,'movie.mkv');
 await runFfmpeg(['-v','error','-f','lavfi','-i','testsrc2=size=320x240:rate=10','-f','lavfi','-i','sine=frequency=440','-t','1','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-c:a','pcm_s16le',source]);
 const info=await stat(source);
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('movie',?,'movie.mkv','video',?,1,'fixture')").run(source,info.size);
 const cookie=await pair(),session=randomUUID(),endpoint='/api/media/movie/playback',params='?session='+session;
 const post={method:'POST',body:JSON.stringify({action:'remux',session})};
 expect((await request(endpoint,post)).status).toBe(401);
 expect((await request(endpoint,post,cookie)).status).toBe(200);
 await vi.waitFor(async()=>expect((await (await request(endpoint+'-status'+params,{},cookie)).json()).state).toBe('ready'),{timeout:12000});
 const result=await request(endpoint+params,{headers:{Range:'bytes=4-7'}},cookie);
 expect(result.status).toBe(206);expect(await result.text()).toBe('ftyp');
 const cached=db.prepare("SELECT file_path AS file FROM cache_inventory WHERE present=1 AND file_name LIKE 'playback-%'").get() as {file:string};
 expect(await probeVideoMetadata(cached.file)).toMatchObject({videoCodec:'h264',audioCodec:'aac'});
 const before=await stat(cached.file),other=randomUUID();
 await request(endpoint,{method:'POST',body:JSON.stringify({action:'remux',session:other})},cookie);
 await vi.waitFor(async()=>expect((await (await request(endpoint+'-status?session='+other,{},cookie)).json()).state).toBe('ready'));
 expect((await stat(cached.file)).mtimeMs).toBe(before.mtimeMs);
 expect(db.prepare("SELECT 1 FROM tasks WHERE kind='video-preview'").get()).toBeUndefined();
 hideMedia(db,'movie');service.lan.revalidate();
 expect((await request(endpoint+'?session='+other,{},cookie)).status).toBe(404);
 expect((await request(endpoint,post,cookie)).status).toBe(404);
});
