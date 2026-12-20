import {it,expect,beforeEach,afterEach,vi} from 'vitest';
import {mkdtemp,mkdir,writeFile,readFile,rm,readdir,stat} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import os from 'node:os';import path from 'node:path';import sharp from 'sharp';
import {openDatabase,createAlbum,addMediaToAlbum,createTag,setMediaTags,hideMedia,type LuminaDatabase} from '@lumina/storage';
import {rolePresets} from '@lumina/contracts';import {LibraryService} from './service.js';
let root:string,db:LuminaDatabase,service:LibraryService,url:string,admin:string,bytes:Buffer;
const cmd=(input:any)=>service.handle(input) as Promise<any>;
function req(route:string,cookie='',data?:any){return fetch(url+route,{method:data===undefined?'GET':'POST',headers:{...cookie?{Cookie:cookie}:{},...data===undefined?{}:{Origin:url,'Content-Type':'application/json'}},body:data===undefined?undefined:JSON.stringify(data)});}
async function pair(id=admin){const state=await cmd({type:'lan.pair',accountId:id}),response=await req('/api/pair','',{code:state.pairing.code});expect(response.status).toBe(200);return response.headers.get('set-cookie')!.split(';')[0]!;}
async function member(permissions=rolePresets.family,album?:string){const {id}=await cmd({type:'security.create',username:'member',password:'password-123'});await cmd({type:'security.update',id,role:'member',enabled:true,permissions,albumAccessMode:album?'selected':'all',albumRules:album?[{albumId:album,view:true,export:true}]:[]});return id;}
async function begin(cookie:string,options:any={}){const response=await req('/api/uploads',cookie,{clientId:randomUUID(),name:'uploaded.jpg',size:bytes.length,...options});expect(response.status).toBe(200);return response.json();}
async function chunk(cookie:string,id:string,offset:number,data=bytes){return fetch(url+`/api/uploads/${id}/chunk?offset=${offset}`,{method:'POST',headers:{Cookie:cookie,Origin:url,'Content-Type':'application/octet-stream'},body:new Uint8Array(data)});}
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-lan-actions-'));db=openDatabase(path.join(root,'library.db'));const assets=path.join(root,'mobile');await mkdir(assets);await writeFile(path.join(assets,'index.html'),'fixture');service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:assets});bytes=await sharp({create:{width:80,height:60,channels:3,background:'#456789'}}).jpeg().toBuffer();for(const id of ['one','two']){const file=path.join(root,id+'.jpg');await writeFile(file,bytes);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,1,?)").run(id,file,id+'.jpg',bytes.length,id);}admin=(await cmd({type:'security.setup',username:'admin',password:'password-123'})).user.id;url=(await service.lan.start('127.0.0.1',0)).url!;await cmd({type:'lan.configureWrites',directory:path.join(root,'uploads'),reviewMembers:true,maxMB:100});});
afterEach(async()=>{service.close();db.close();await rm(root,{recursive:true,force:true,maxRetries:5});});
it('honors download capability as well as album delivery scope, and reauthorizes original reads',async()=>{const album=createAlbum(db,'allowed');addMediaToAlbum(db,album.id,['one']);const id=await member({...rolePresets.family,download:false},album.id),cookie=await pair(id);expect((await req('/api/media/one/details',cookie).then(r=>r.json())).canDownload).toBe(false);expect((await req('/api/media/one/original',cookie)).status).toBe(403);expect((await req('/api/media/two/original',cookie)).status).toBe(404);const allowed=await pair();const response=await req('/api/media/one/original',allowed);expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);hideMedia(db,'one');expect((await req('/api/media/one/original',allowed)).status).toBe(404);});
it('edits tags and album membership as the mobile actor without changing desktop identity',async()=>{const album=createAlbum(db,'album');addMediaToAlbum(db,album.id,['one']);const tag=createTag(db,'tag');setMediaTags(db,'one',['tag']);const id=await member(),cookie=await pair(id);const input={type:'media.addTag',id:'two',tagName:'tag',pathIds:[tag]};expect((await req('/api/edit',cookie,input)).status).toBe(200);expect(db.prepare("SELECT 1 FROM media_tags WHERE media_id='two' AND tag_id=?").get(tag)).toBeTruthy();expect((await req('/api/edit',cookie,{type:'albums.addMedia',id:album.id,mediaIds:['two']})).status).toBe(200);expect((await cmd({type:'security.status'})).user.id).toBe(admin);expect(db.prepare("SELECT actor_id FROM security_audit WHERE action='media.addTag' ORDER BY id DESC LIMIT 1").get()).toEqual({actor_id:id});expect((await req('/api/edit',cookie,{type:'security.disable',password:'password-123'})).status).toBe(400);});
it('rejects denied and out-of-scope edits without modifying media',async()=>{const album=createAlbum(db,'limited');addMediaToAlbum(db,album.id,['one']);const id=await member(rolePresets.guest,album.id),cookie=await pair(id);expect((await req('/api/edit',cookie,{type:'jobs.start',kind:'delete',deleteMode:'software',mediaIds:['one'],confirm:true})).status).toBe(409);expect((await req('/api/edit',cookie,{type:'albums.addMedia',id:album.id,mediaIds:['two']})).status).toBe(409);expect(db.prepare('SELECT COUNT(*) AS n FROM media').get()).toEqual({n:2});});
it('rejects paths, unknown fields, unconfigured upload and unauthorized upload before touching disk',async()=>{const id=await member(rolePresets.guest),cookie=await pair(id);expect((await req('/api/uploads',cookie,{clientId:randomUUID(),name:'a.jpg',size:1})).status).toBe(409);const adminCookie=await pair();for(const name of ['../escape.jpg','C:\\a.jpg','.secret.jpg','a.jpg/evil'])expect((await req('/api/uploads',adminCookie,{clientId:randomUUID(),name,size:1})).status).toBe(400);expect(db.prepare('SELECT COUNT(*) AS n FROM lan_uploads').get()).toEqual({n:0});});
it('uploads in bounded chunks, accepts identical retries, rejects changed chunks and publishes once',async()=>{const cookie=await pair(),clientId=randomUUID(),row=await begin(cookie,{clientId});expect((await begin(cookie,{clientId})).id).toBe(row.id);const part=bytes.subarray(0,100);expect((await chunk(cookie,row.id,0,part)).status).toBe(200);expect((await chunk(cookie,row.id,0,part)).status).toBe(200);expect((await chunk(cookie,row.id,0,Buffer.alloc(100))).status).toBe(409);expect((await chunk(cookie,row.id,101,bytes.subarray(100))).status).toBe(409);expect((await chunk(cookie,row.id,100,bytes.subarray(100))).status).toBe(200);let completed=await req(`/api/uploads/${row.id}/complete`,cookie,{});expect(completed.status).toBe(200);const result=await completed.json();expect(result.state).toBe('completed');expect((await req(`/api/uploads/${row.id}/complete`,cookie,{}).then(r=>r.json())).mediaId).toBe(result.mediaId);expect(await readFile(path.join(root,'uploads','uploaded.jpg'))).toEqual(bytes);expect((await readdir(path.join(root,'uploads'))).filter(v=>v.endsWith('.jpg'))).toEqual(['uploaded.jpg']);});
it('holds member uploads for review, applies the selected album and paths, and keeps owner sessions isolated',async()=>{const album=createAlbum(db,'allowed');addMediaToAlbum(db,album.id,['one']);const tag=createTag(db,'旅行');setMediaTags(db,'one',['旅行']);const id=await member(rolePresets.family,album.id),cookie=await pair(id),row=await begin(cookie,{albumId:album.id,tags:[[tag]]});expect((await chunk(cookie,row.id,0)).status).toBe(200);expect((await req(`/api/uploads/${row.id}/complete`,cookie,{}).then(r=>r.json())).state).toBe('review');expect(db.prepare("SELECT 1 FROM media WHERE file_name='uploaded.jpg'").get()).toBeUndefined();expect((await req(`/api/uploads/${row.id}/review`,cookie,{approve:true})).status).toBe(409);const adminCookie=await pair(),approved=await req(`/api/uploads/${row.id}/review`,adminCookie,{approve:true});expect(approved.status).toBe(200);const result=await approved.json();expect(result.state).toBe('completed');expect((await req('/api/media',cookie).then(r=>r.json())).items.some((v:any)=>v.id===result.mediaId)).toBe(true);expect(db.prepare('SELECT 1 FROM media_tags WHERE media_id=? AND tag_id=?').get(result.mediaId,tag)).toBeTruthy();});
it('resumes received bytes across a core restart and refuses another owner',async()=>{const owner=await member(),cookie=await pair(owner),row=await begin(cookie);expect((await chunk(cookie,row.id,0,bytes.subarray(0,100))).status).toBe(200);const other=await pair();expect((await chunk(other,row.id,100,bytes.subarray(100))).status).toBe(409);service.close();db.close();db=openDatabase(path.join(root,'library.db'));service=new LibraryService(db,path.join(root,'cache'),{mobileAssetRoot:path.join(root,'mobile')});await cmd({type:'security.login',username:'admin',password:'password-123'});url=(await service.lan.start('127.0.0.1',0)).url!;const resumed=await pair(owner),rows=await req('/api/uploads',resumed).then(r=>r.json());expect(rows.items[0].received).toBe(100);expect((await chunk(resumed,row.id,100,bytes.subarray(100))).status).toBe(200);});
it('pauses through desktop task controls, resumes bytes, cancels staging and separates upload identities by owner',async()=>{const owner=await member(),cookie=await pair(owner),adminCookie=await pair(),row=await begin(cookie);const identity=await req('/api/permissions',cookie).then(r=>r.json()),other=await req('/api/permissions',adminCookie).then(r=>r.json());expect(identity.uploadOwner).toMatch(/^[a-f0-9]{64}$/);expect(identity.uploadOwner).not.toBe(other.uploadOwner);expect((await req('/api/permissions',cookie).then(r=>r.json())).uploadOwner).toBe(identity.uploadOwner);expect((await chunk(cookie,row.id,0,bytes.subarray(0,100))).status).toBe(200);await cmd({type:'jobs.control',id:row.id,action:'pause'});expect(db.prepare('SELECT status,processed FROM tasks WHERE id=?').get(row.id)).toEqual({status:'paused',processed:100});expect((await chunk(cookie,row.id,100,bytes.subarray(100))).status).toBe(200);await cmd({type:'jobs.control',id:row.id,action:'cancel'});expect(db.prepare('SELECT status FROM tasks WHERE id=?').get(row.id)).toEqual({status:'cancelled'});expect(await readdir(path.join(root,'uploads','.lumina-lan-inbox'))).toEqual([]);expect((await chunk(cookie,row.id,0)).status).toBe(409);const retry=await begin(cookie);expect(retry.id).not.toBe(row.id);expect((await chunk(cookie,retry.id,0)).status).toBe(200);});
it('revokes writes after permission changes and preserves files when download/export are denied',async()=>{const id=await member(),cookie=await pair(id),row=await begin(cookie);db.prepare('UPDATE accounts SET policy_version=policy_version+1 WHERE id=?').run(id);expect((await chunk(cookie,row.id,0)).status).toBe(401);expect((await req('/api/edit',cookie,{type:'albums.create',name:'forbidden'})).status).toBe(401);expect(db.prepare('SELECT received FROM lan_uploads WHERE id=?').get(row.id)).toEqual({received:0});});
it('shares only selected public media after password validation and blocks download when disabled',async()=>{const cookie=await pair(),response=await req('/api/shares',cookie,{mediaIds:['one'],password:'share-password',hours:1,download:false});expect(response.status).toBe(200);const share=await response.json();expect((await req('/api/shared/access','',{secret:share.secret,password:'wrong'})).status).toBe(401);const access=await req('/api/shared/access','',{secret:share.secret,password:'share-password'});expect(access.status).toBe(200);const shared=access.headers.get('set-cookie')!.split(';')[0]!,value=await access.json();expect(value.items.map((v:any)=>v.id)).toEqual(['one']);expect(JSON.stringify(value)).not.toContain(root);expect((await req('/api/media',shared)).status).toBe(401);expect((await req('/api/shared/media/two/thumbnail',shared)).status).toBe(404);expect((await req('/api/shared/media/one/original',shared)).status).toBe(403);expect((await req('/api/shared/media/one/thumbnail',shared)).status).toBe(200);const stored=JSON.stringify(db.prepare('SELECT * FROM lan_shares').all());expect(stored).not.toContain('share-password');expect(stored).not.toContain(share.secret);await req(`/api/shares/${share.id}/revoke`,cookie,{});expect((await req('/api/shared/media/one/thumbnail',shared)).status).toBe(401);});
it('invalidates anonymous access on expiry, hidden media and owner permission changes',async()=>{const cookie=await pair(),share=await req('/api/shares',cookie,{mediaIds:['one'],password:'share-password',hours:1,download:true}).then(r=>r.json()),access=await req('/api/shared/access','',{secret:share.secret,password:'share-password'}),shared=access.headers.get('set-cookie')!.split(';')[0]!;hideMedia(db,'one');expect((await req('/api/shared/media/one/original',shared)).status).toBe(404);db.prepare('UPDATE lan_shares SET expires=0').run();expect((await req('/api/shared/media/one/thumbnail',shared)).status).toBe(401);});
it('embeds an sRGB profile in browser previews and preserves original download bytes',async()=>{const cookie=await pair(),response=await req('/api/media/one/preview',cookie),metadata=await sharp(Buffer.from(await response.arrayBuffer())).metadata();expect(metadata.icc?.length).toBeGreaterThan(0);expect(await req('/api/media/one/original',cookie).then(async r=>Buffer.from(await r.arrayBuffer()))).toEqual(bytes);});

it('watermarks every anonymous image route including downloads, reuses one render and blocks raw-file bypass after revocation',async()=>{
 const cookie=await pair(),created=await req('/api/shares',cookie,{mediaIds:['one'],password:'share-password',hours:1,download:true,watermark:{text:'Lumina <test>',position:'center',opacity:1,scale:.09}}).then(r=>r.json());
 const access=await req('/api/shared/access','',{secret:created.secret,password:'share-password'}),shared=access.headers.get('set-cookie')!.split(';')[0]!;expect((await access.json()).watermarked).toBe(true);
 const ready=async(kind:string)=>{for(let attempt=0;attempt<100;attempt++){const response=await req('/api/shared/media/one/status?kind='+kind,shared);expect(response.status).toBe(200);const state=await response.json();if(state.state==='ready')return;expect(state.state).not.toBe('failed');await new Promise(resolve=>setTimeout(resolve,25));}throw Error('watermarked render timed out');};
 for(const kind of ['thumbnail','preview-full','original']){await ready(kind);const response=await req('/api/shared/media/one/'+kind,shared);expect(response.status).toBe(200);const actual=Buffer.from(await response.arrayBuffer());expect(actual.equals(bytes)).toBe(false);expect((await sharp(actual).metadata()).format).toBe('png');}
 const tasks=db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE kind='share-preview'").get();await ready('original');expect(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE kind='share-preview'").get()).toEqual(tasks);
 expect((await req('/api/media/one/original',shared)).status).toBe(401);expect((await req('/api/shared/media/two/original',shared)).status).toBe(404);await req(`/api/shares/${created.id}/revoke`,cookie,{});expect((await req('/api/shared/media/one/original',shared)).status).toBe(401);expect(await readFile(path.join(root,'one.jpg'))).toEqual(bytes);
});
it('does not allow a watermarked-share status endpoint to enable a forbidden original download',async()=>{
 const cookie=await pair(),created=await req('/api/shares',cookie,{mediaIds:['one'],password:'share-password',hours:1,download:false,watermark:{text:'private'}}).then(r=>r.json()),access=await req('/api/shared/access','',{secret:created.secret,password:'share-password'}),shared=access.headers.get('set-cookie')!.split(';')[0]!;
 expect((await req('/api/shared/media/one/status?kind=original',shared)).status).toBe(403);expect((await req('/api/shared/media/one/original',shared)).status).toBe(403);expect(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE kind='share-preview'").get()).toEqual({n:0});
});

async function liveFixture(){
 const token=Buffer.from(' content.identifier '+randomUUID());
 const still=Buffer.concat([bytes,token]);
 const clip=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypisom0000000000000000'),token]);
 const file=path.join(root,'搭档.mov');
 await writeFile(path.join(root,'one.jpg'),still);await writeFile(file,clip);
 db.prepare("UPDATE media SET size_bytes=? WHERE id='one'").run(still.length);
 db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES('partner',?,'搭档.mov','video',?,1,'v1')").run(file,clip.length);
 db.prepare("INSERT INTO media_details(media_id,metadata_json) VALUES('partner',?)").run(JSON.stringify({duration:2}));
 return {still,clip};
}

const mobileDelete=(mediaIds:string[])=>({type:'jobs.start',kind:'delete',deleteMode:'software',confirm:true,mediaIds,requestId:randomUUID()});
it('checks member permission again before retrying a mobile file',async()=>{
 const account=await member({...rolePresets.family,deleteMedia:true}),cookie=await pair(account);
 const put=vi.spyOn(service.organization.recycle,'put').mockRejectedValue(Error('busy'));
 const submitted=await req('/api/edit',cookie,mobileDelete(['one']));
 expect(submitted.status).toBe(200);
 const {id}=await submitted.json(),jobs=service.organization.jobs;
 await vi.waitFor(()=>expect(jobs.result(id).phase).toContain('重试'));
 await cmd({type:'security.update',id:account,role:'member',enabled:true,permissions:{...rolePresets.guest},albumAccessMode:'all',albumRules:[]});
 await vi.waitFor(()=>expect(jobs.isActive(id)).toBe(false),{timeout:4000});
 expect(jobs.result(id).status).toBe('paused');
 expect(put).toHaveBeenCalledTimes(1);
 expect(await readFile(path.join(root,'one.jpg'))).toEqual(bytes);
},7000);

it('protects album structure, validates deletion previews and keeps the original media',async()=>{
 const owner=await pair(),parent=createAlbum(db,'parent'),child=createAlbum(db,'child');
 addMediaToAlbum(db,child.id,['one']);
 const limited=await pair(await member({...rolePresets.family,editAlbums:true},child.id));
 const edit=(data:unknown,cookie=owner)=>req('/api/edit',cookie,data);
 const move={type:'albums.move',id:child.id,parentId:parent.id};
 expect((await edit(move,limited)).status).toBe(409);
 expect((await edit({type:'albums.deletePreview',id:child.id},limited)).status).toBe(409);
 expect((await edit({type:'albums.setCover',id:child.id,mediaId:'one'})).status).toBe(200);
 expect((await edit(move)).status).toBe(200);
 const preview=async()=> (await edit({type:'albums.deletePreview',id:parent.id})).json();
 const plan=await preview();
 expect(plan.children).toEqual(['child']);
 const remove={type:'albums.delete',id:parent.id,revision:plan.revision,confirm:true};
 expect((await edit({type:'albums.update',id:child.id,name:'renamed'})).status).toBe(200);
 expect((await edit(remove)).status).toBe(409);
 expect((await edit({...remove,revision:(await preview()).revision})).status).toBe(200);
 expect(db.prepare('SELECT count(*) AS n FROM albums WHERE id IN(?,?)').get(parent.id,child.id)).toEqual({n:0});
 expect(await readFile(path.join(root,'one.jpg'))).toEqual(bytes);
});
it('deduplicates mobile trash requests and retries only failed files three times in one job',async()=>{
 const cookie=await pair(),move=mobileDelete(['one','two']);
 const recycle=service.organization.recycle,put=recycle.put.bind(recycle);
 const file=path.join(root,'one.jpg');
 db.prepare("UPDATE media SET modified_at_ms=? WHERE id='one'").run((await stat(file)).mtimeMs);
 const attempts=vi.spyOn(recycle,'put').mockImplementation(async(id,...rest)=>{
  if(id==='two')throw Error('file busy');
  await put(id,...rest);
 });
 const edit=async(input:unknown)=>req('/api/edit',cookie,input);
 const [first,second]=await Promise.all([edit(move),edit(move)]);
 expect(first.status).toBe(200);
 const {id}=await first.json();
 expect(await second.json()).toEqual({id});
 expect((await edit({...move,mediaIds:['one']})).status).toBe(409);
 await vi.waitFor(()=>expect(service.organization.jobs.isActive(id)).toBe(false),{timeout:6500});
 expect(await (await edit(move)).json()).toEqual({id});
 expect(await (await edit({type:'batch.status',id})).json()).toEqual({status:'failed',processed:2,total:2,completed:['one']});
 expect(attempts.mock.calls.map(row=>row[0])).toEqual(['one','two','two','two','two']);
 expect(db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE kind='delete'").get()).toEqual({n:1});
 expect(await readFile(path.join(root,'two.jpg'))).toEqual(bytes);
},10000);

it('finishes mobile trash after transient failure without further phone requests',async()=>{
 const cookie=await pair(),file=path.join(root,'one.jpg');
 db.prepare("UPDATE media SET modified_at_ms=? WHERE id='one'").run((await stat(file)).mtimeMs);
 const put=vi.spyOn(service.organization.recycle,'put').mockRejectedValueOnce(Error('busy'));
 const {id}=await (await req('/api/edit',cookie,mobileDelete(['one']))).json();
 await vi.waitFor(()=>expect(service.organization.jobs.result(id).status).toBe('completed'),{timeout:4000});
 expect(put).toHaveBeenCalledTimes(2);
 expect(db.prepare('SELECT media_id FROM trash_entries').all()).toEqual([{media_id:'one'}]);
},7000);

it.each(['pause','cancel'] as const)('honors %s during the mobile retry delay',async action=>{
 const cookie=await pair();
 const put=vi.spyOn(service.organization.recycle,'put').mockRejectedValue(Error('busy'));
 const {id}=await (await req('/api/edit',cookie,mobileDelete(['one']))).json();
 const jobs=service.organization.jobs;
 await vi.waitFor(()=>expect(jobs.result(id).phase).toContain('重试'));
 jobs.control(id,action);
 await vi.waitFor(()=>expect(jobs.isActive(id)).toBe(false));
 expect(put).toHaveBeenCalledTimes(1);
 expect(jobs.result(id).status).toBe(action==='pause'?'paused':'cancelled');
});
async function receive(cookie:string,options:object={}){
 const password='share-password';
 const created=await req('/api/shares',cookie,{mediaIds:['one'],password,hours:1,download:true,includeLive:true,...options});
 expect(created.status).toBe(200);
 const {secret,id}=await created.json(),access=await req('/api/shared/access','',{secret,password});
 expect(access.status).toBe(200);
 return {id,cookie:access.headers.get('set-cookie')!.split(';')[0]!,items:(await access.json()).items};
}
it('streams one selected pair, never exposes the companion as a separate shared item and closes on revocation',async()=>{
 const {clip,still}=await liveFixture(),owner=await pair(),guest=await receive(owner);
 expect(guest.items).toHaveLength(1);expect(guest.items[0].live).toBe('paired');
 expect((await req('/api/shared/media/partner/video',guest.cookie)).status).toBe(404);
 const part=await fetch(url+'/api/shared/media/one/live',{headers:{Cookie:guest.cookie,Range:'bytes=4-11'}});
 expect(part.status).toBe(206);expect(Buffer.from(await part.arrayBuffer())).toEqual(clip.subarray(4,12));
 for(const [base,cookie] of [['/api/media/',owner],['/api/shared/media/',guest.cookie]] as const){
  const result=await req(base+'one/live.zip',cookie);
  expect(result.status).toBe(200);expect(result.headers.get('content-type')).toBe('application/zip');
  const zip=Buffer.from(await result.arrayBuffer());expect(Number(result.headers.get('content-length'))).toBe(zip.length);
  const end=zip.length-22;expect(zip.readUInt32LE(end)).toBe(0x06054b50);expect(zip.readUInt16LE(end+10)).toBe(2);
  let at=zip.readUInt32LE(end+16);
  for(const [name,original] of [['one.jpg',still],['搭档.mov',clip]] as const){
   expect(zip.readUInt32LE(at)).toBe(0x02014b50);
   const size=zip.readUInt32LE(at+24),n=zip.readUInt16LE(at+28),start=zip.readUInt32LE(at+42)+30+n;
   expect(zip.toString('utf8',at+46,at+46+n)).toEqual(name);expect(zip.subarray(start,start+size)).toEqual(original);
   at+=46+n;
  }
  expect(at).toBe(end);
 }
 await req('/api/shares/'+guest.id+'/revoke',owner,{});
 expect((await req('/api/shared/media/one/live.zip',guest.cookie)).status).toBe(401);
});
it('keeps previous, static and watermarked shares still-only and enforces the download flag',async()=>{
 await liveFixture();const owner=await pair();
 for(const options of [{includeLive:undefined},{includeLive:false,watermark:{text:'sample'}}]){
  const guest=await receive(owner,options);
  expect(guest.items[0].live).toBeUndefined();
  for(const route of ['live','live.zip'])expect((await req('/api/shared/media/one/'+route,guest.cookie)).status).toBe(404);
 }
 const guest=await receive(owner,{download:false});
 expect((await req('/api/shared/media/one/live',guest.cookie)).status).toBe(200);
 expect((await req('/api/shared/media/one/live.zip',guest.cookie)).status).toBe(403);
 const options={mediaIds:['one'],password:'share-password',hours:1,download:true,includeLive:true};
 expect((await req('/api/shares',owner,{...options,watermark:{text:'mark'}})).status).toBe(409);
 expect((await req('/api/shares',owner,{...options,mediaIds:['one','two']})).status).toBe(409);
});
it('rejects a changed or hidden partner and does not extend member album rights',async()=>{
 await liveFixture();const owner=await pair(),guest=await receive(owner);
 const album=createAlbum(db,'still only');addMediaToAlbum(db,album.id,['one']);
 const limited=await pair(await member({...rolePresets.family,download:true,export:true},album.id));
 expect((await req('/api/media/one/live.zip',limited)).status).toBe(404);
 expect((await req('/api/shares',limited,{mediaIds:['one'],password:'share-password',hours:1,download:true,includeLive:true})).status).toBe(409);
 db.prepare("UPDATE media SET fingerprint='v2' WHERE id='partner'").run();
 expect((await req('/api/shared/media/one/live',guest.cookie)).status).toBe(404);
 db.prepare("UPDATE media SET fingerprint='v1' WHERE id='partner'").run();
 hideMedia(db,'partner');
 for(const route of ['live','live.zip'])expect((await req('/api/shared/media/one/'+route,guest.cookie)).status).toBe(404);
});
it('plays embedded motion as a bounded range while keeping the one original for download',async()=>{
 const video=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypisom0000000000000000')]);
 const photo=Buffer.concat([bytes,Buffer.from(' MicroVideoOffset="'+video.length+'"'),video]);
 await writeFile(path.join(root,'one.jpg'),photo);
 const guest=await receive(await pair());
 expect(guest.items[0].live).toBe('embedded');
 expect(Buffer.from(await (await req('/api/shared/media/one/live',guest.cookie)).arrayBuffer())).toEqual(video);
 expect((await req('/api/shared/media/one/live.zip',guest.cookie)).status).toBe(404);
 expect(Buffer.from(await (await req('/api/shared/media/one/original',guest.cookie)).arrayBuffer())).toEqual(photo);
});

it('applies one tag job to the selected IDs, lists common paths and limits status to the submitting device',async()=>{
 const tag=createTag(db,'test-batch');
 await cmd({type:'media.addTag',id:'one',tagName:'test-batch',pathIds:[tag]});
 const owner=await pair(),other=await pair();
 const edit=(body:object,cookie=owner)=>req('/api/edit',cookie,body);
 const mediaIds=['one','two'];
 const query={type:'media.commonTags',mediaIds};
 const submit={type:'media.batchTag',action:'add',mediaIds,pathIds:[tag]};
 const done=async(job:string)=>{
  const status={type:'batch.status',id:job};
  expect((await edit(status,other)).status).toBe(409);
  for(let n=0;n<100;n++){
   const response=await edit(status);expect(response.status).toBe(200);
   const task=await response.json();
   if(task.status==='completed'){expect(task).toEqual({status:'completed',total:2,processed:2});return;}
   await new Promise(r=>setTimeout(r,30));
  }
  throw Error('batch timeout');
 };
 expect((await edit({...submit,mediaIds:['one','one']})).status).toBe(400);
 expect((await edit({...submit,mediaIds:Array.from({length:101},(_,i)=>String(i))})).status).toBe(400);
 expect((await edit({...submit,action:'remove'})).status).toBe(409);
 expect((await edit({...submit,pathIds:['missing']})).status).toBe(409);
 const created=await edit(submit);expect(created.status,await created.clone().text()).toBe(200);await done((await created.json()).id);
 expect((await (await edit(query)).json()).items).toEqual([{name:'test-batch',path:[tag]}]);
 const remove=await edit({...submit,action:'remove'});expect(remove.status).toBe(200);await done((await remove.json()).id);
 expect((await (await edit(query)).json()).items).toEqual([]);
});
it('checks the entire batch against account and album permissions before editing',async()=>{
 const tag=createTag(db,'scope-test'),album=createAlbum(db,'visible');addMediaToAlbum(db,album.id,['one']);
 await cmd({type:'media.addTag',id:'one',tagName:'scope-test',pathIds:[tag]});
 const id=await member({...rolePresets.family,editTags:true},album.id);
 const cookie=await pair(id),command={type:'media.batchTag',action:'add',mediaIds:['one','two'],pathIds:[tag]};
 expect((await req('/api/edit',cookie,command)).status).toBe(409);
 expect((await req('/api/edit',cookie,{type:'media.commonTags',mediaIds:['two']})).status).toBe(409);
 expect(db.prepare('SELECT count(*) AS n FROM media_tags WHERE tag_id=?').get(tag)).toEqual({n:1});
 const accepted=await req('/api/edit',cookie,{...command,mediaIds:['one']});expect(accepted.status,await accepted.clone().text()).toBe(200);
});
it('hides batch tag operations from a read-only account',async()=>{
 const id=await member(rolePresets.guest),cookie=await pair(id),tag=createTag(db,'guest-test');
 expect((await req('/api/edit',cookie,{type:'media.commonTags',mediaIds:['one','two']})).status).toBe(409);
 expect((await req('/api/edit',cookie,{type:'media.batchTag',action:'add',mediaIds:['one','two'],pathIds:[tag]})).status).toBe(409);
});

it('moves a recognized live pair together only when all files are authorized',async()=>{
 await liveFixture();
 for(const row of db.prepare('SELECT id,absolute_path AS file FROM media').all() as {id:string;file:string}[]){
  db.prepare('UPDATE media SET modified_at_ms=? WHERE id=?').run((await stat(row.file)).mtimeMs,row.id);
 }
 const adminCookie=await pair();
 const live=await req('/api/media/one/live-info',adminCookie);
 expect((await live.json()).companionId).toBe('partner');
 const album=createAlbum(db,'photo only');addMediaToAlbum(db,album.id,['one','two']);
 const limited=await pair(await member({...rolePresets.family,deleteMedia:true},album.id));
 const move={type:'jobs.start',kind:'delete',deleteMode:'software',confirm:true,mediaIds:['one','two']};
 expect((await req('/api/edit',limited,move)).status).toBe(409);
 expect((await req('/api/edit',adminCookie,{...move,deleteMode:'permanent'})).status).toBe(400);
 expect((await req('/api/edit',adminCookie,{...move,confirm:false})).status).toBe(400);
 const accepted=await req('/api/edit',adminCookie,move);expect(accepted.status).toBe(200);
 const {id}=await accepted.json();
 for(let n=0;n<120;n++){
  const task=await (await req('/api/edit',adminCookie,{type:'batch.status',id})).json();
  if(task.status==='completed')break;
  if(task.status==='failed')throw Error(JSON.stringify(db.prepare('SELECT error FROM job_items WHERE task_id=?').all(id)));
  await new Promise(resolve=>setTimeout(resolve,25));
 }
 expect(db.prepare('SELECT media_id AS id FROM trash_entries ORDER BY media_id').all()).toEqual([{id:'one'},{id:'partner'},{id:'two'}]);
});
