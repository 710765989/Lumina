import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {openDatabase,createAlbum,addMediaToAlbum,setMediaTags,setAlbumCover,hideMedia,addLibraryRoot,saveDirectoryConfiguration,applyDirectoryRules,type LuminaDatabase} from '@lumina/storage';
import {rolePresets} from '@lumina/contracts';
import {LibraryService} from './service.js';
import {applyPendingRestore} from './library-backup.js';
let root:string,db:LuminaDatabase,service:LibraryService;
const command=(request:any)=>service.handle(request) as Promise<any>;
it('grants a path-based smart album without exposing a shared sibling branch or its private tags',async()=>{
 const A=await command({type:'tags.create',name:'可见分支'}),B=await command({type:'tags.create',name:'私密分支'}),a=await command({type:'tags.create',name:'共享标签',parentIds:[A.id,B.id]});
 await command({type:'media.addTag',id:'m1',tagName:'共享标签',pathIds:[A.id,a.id]});await command({type:'media.addTag',id:'m2',tagName:'共享标签',pathIds:[B.id,a.id]});
 const rule={relation:'AND',tags:[],notTags:[],tagFilters:[{tagId:a.id,pathIds:[A.id,a.id]}]},preview=await command({type:'smart.preview',rule}),album=await command({type:'smart.save',name:'路径访问',rule,revision:preview.revision});
 const user=await member();await update(user.id,{permissions:{...rolePresets.guest,editTags:true},albumAccessMode:'selected',albumRules:[{albumId:album.id,view:true,export:true}]});await command({type:'tags.setHidden',id:B.id,hidden:true});await login('viewer');
 expect((await command({type:'albums.media',id:album.id})).map((row:any)=>row.id)).toEqual(['m1']);
 expect((await command({type:'tags.list'})).map((tag:any)=>tag.id)).not.toContain(B.id);
 expect((await command({type:'media.tagSummary',mediaIds:['m1']})).map((tag:any)=>tag.path).join()).not.toContain('私密分支');
 await expect(command({type:'media.addTag',id:'m1',tagName:'共享标签',pathIds:[A.id,a.id]})).resolves.toMatchObject({ok:true});
 await expect(command({type:'media.addTag',id:'m1',tagName:'共享标签',pathIds:[B.id,a.id]})).rejects.toThrow('隐藏标签');
});
const login=(username='admin',password='password-123')=>command({type:'security.login',username,password});
async function member(name='viewer'){return command({type:'security.create',username:name,password:'password-123'});}
async function update(id:string,extra:any={}){const account=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===id);return command({type:'security.update',id,enabled:true,role:'member',permissions:rolePresets.guest,albumRules:[],...account,permissionProfileId:null,...extra});}
beforeEach(async()=>{root=await mkdtemp(path.join(os.tmpdir(),'lumina-security-'));db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));for(let i=1;i<=3;i++){const file=path.join(root,`photo-${i}.jpg`);await sharp({create:{width:30,height:20,channels:3,background:'blue'}}).jpeg().toFile(file);db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',?,1,?)").run('m'+i,file,path.basename(file),(await readFile(file)).length,'fp'+i);}await command({type:'security.setup',username:'admin',password:'password-123'});});
afterEach(async()=>{service.close();if(db.open)db.close();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});vi.restoreAllMocks();});

it('enables accounts explicitly, stores only salted hashes, and gates all application data after logout',async()=>{
 const account=(await command({type:'security.accounts'})).items[0];expect(account.password_hash).toBeUndefined();const stored=(db.prepare('SELECT password_hash FROM accounts').get() as any).password_hash;expect(stored).not.toContain('password-123');expect(stored).toMatch(/^scrypt-v1/);
 await command({type:'security.logout'});for(const type of ['media.list','albums.list','tags.list','media.stats','roots.list','tasks.list','backup.status'])await expect(command({type})).rejects.toThrow('登录');expect((await command({type:'security.status'})).user).toBeNull();expect((await login()).user.username).toBe('admin');
});
it('persists login cooldown for known and unknown accounts and never audits passwords',async()=>{
 await command({type:'security.logout'});for(let i=0;i<5;i++)await expect(login('admin','wrong-password')).rejects.toThrow('账号或密码');await expect(login()).rejects.toThrow('5分钟');await expect(login('unknown','wrong-password')).rejects.toThrow('账号或密码');
 expect(JSON.stringify(db.prepare('SELECT * FROM security_audit').all())).not.toMatch(/password-123|wrong-password|password_hash/);db.prepare('UPDATE security_login_limits SET locked_until=?').run(Date.now()-1);expect((await login()).user.role).toBe('admin');
});
it('starts members as viewers and blocks direct writes, filesystem handoff, settings and other accounts',async()=>{
 const user=await member();await login('viewer');expect((await command({type:'media.list'}))).toHaveLength(3);for(const request of [{type:'media.addTag',id:'m1',tagName:'blocked'},{type:'jobs.start',kind:'delete',mediaIds:['m1']},{type:'access.external',action:'show-file',mediaIds:['m1']},{type:'media.delivery',mediaIds:['m1']},{type:'roots.addAndScan',absolutePath:root},{type:'security.accounts'},{type:'backup.status'},{type:'tags.create',name:'blocked'}])await expect(command(request)).rejects.toThrow(/权限|管理员/);
 expect((await command({type:'security.status'})).user.id).toBe(user.id);expect(db.prepare('SELECT * FROM media_tags').all()).toHaveLength(0);
});
it('applies inherited album restrictions to search, counts, formats, tags, covers, timeline and direct delivery',async()=>{
 const parent=createAlbum(db,'restricted'),child=createAlbum(db,'child');db.prepare('UPDATE albums SET parent_id=? WHERE id=?').run(parent.id,child.id);addMediaToAlbum(db,child.id,['m1']);setMediaTags(db,'m1',['private-tag']);setMediaTags(db,'m2',['public-tag']);const shared=createAlbum(db,'shared');addMediaToAlbum(db,shared.id,['m1','m2']);setAlbumCover(db,shared.id,'m1');hideMedia(db,'m3');const user=await member();await update(user.id,{albumRules:[{albumId:parent.id,view:false,export:false}]});await login('viewer');
 expect((await command({type:'media.list'})).map((m:any)=>m.id)).toEqual(['m2']);expect((await command({type:'media.filteredStats',query:''})).total).toBe(1);expect((await command({type:'media.stats'})).total).toBe(1);expect((await command({type:'media.stats'})).photoSizeBytes).toBe((await readFile(path.join(root,'photo-2.jpg'))).length);expect(await command({type:'media.search',query:'photo-1'})).toEqual([]);expect((await command({type:'tags.list'})).map((t:any)=>t.name)).toEqual(['public-tag']);const albums=await command({type:'albums.list'});expect(albums.map((a:any)=>a.name)).toEqual(['shared']);expect(albums[0].cover.id).toBe('m2');expect((db.prepare('SELECT manual_cover_media_id AS id FROM albums WHERE id=?').get(shared.id) as any).id).toBe('m1');expect((await command({type:'media.timeline',query:''}))[0].count).toBe(1);
 for(const id of ['m1','m3'])for(const type of ['media.thumbnail','media.details','media.filePath','media.previewPath'])await expect(command({type,id})).rejects.toThrow('不可访问');await expect(command({type:'albums.media',id:child.id})).rejects.toThrow('不可访问');
});
it('updates smart-album restrictions dynamically as tag rules and memberships change',async()=>{
 const tag=await command({type:'tags.create',name:'secret'});await command({type:'media.addTag',id:'m1',tagName:'secret'});const rule={relation:'AND',tags:[tag.id],notTags:[],excludedMediaIds:[]},preview=await command({type:'smart.preview',rule}),album=await command({type:'smart.save',name:'secret smart',rule,revision:preview.revision});const user=await member();await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});await login('viewer');expect((await command({type:'media.list'})).map((m:any)=>m.id)).not.toContain('m1');setMediaTags(db,'m2',['secret']);expect((await command({type:'media.list'})).map((m:any)=>m.id)).toEqual(['m3']);
});

it('limits selected-album accounts to positive grants, preserving overlap without exposing parent or siblings',async()=>{
 const parent=createAlbum(db,'root directory'),allowed=createAlbum(db,'allowed'),screenshots=createAlbum(db,'screenshots');
 db.prepare('UPDATE albums SET parent_id=? WHERE id IN (?,?)').run(parent.id,allowed.id,screenshots.id);
 addMediaToAlbum(db,parent.id,['m1','m2','m3']);addMediaToAlbum(db,allowed.id,['m1']);addMediaToAlbum(db,screenshots.id,['m1','m2']);
 setMediaTags(db,'m1',['allowed-tag']);setMediaTags(db,'m2',['private-tag']);
 const user=await member('user4');await update(user.id,{albumAccessMode:'selected',permissions:{...rolePresets.family},albumRules:[{albumId:parent.id,view:true,export:false,navigationOnly:true},{albumId:allowed.id,view:true,export:true},{albumId:screenshots.id,view:false,export:false}]});await login('user4');
 expect((await command({type:'media.list'})).map((row:any)=>row.id)).toEqual(['m1']);
 expect((await command({type:'media.search',query:'photo-2'}))).toEqual([]);
 for(const type of ['media.stats','media.filteredStats'])expect((await command({type,query:''})).total).toBe(1);
 expect((await command({type:'media.timeline',query:''}))[0].count).toBe(1);
 expect((await command({type:'tags.list'})).map((row:any)=>row.name)).toEqual(['allowed-tag']);
 const albums=await command({type:'albums.list'});expect(albums.map((row:any)=>row.id).sort()).toEqual([parent.id,allowed.id].sort());expect(albums.find((row:any)=>row.id===parent.id)).toMatchObject({kind:'folder',navigationOnly:true,cover:null,mediaCount:0});
 expect((await command({type:'albums.media',id:parent.id})).map((row:any)=>row.id)).toEqual(['m1']);
 for(const id of ['m2','m3'])for(const type of ['media.thumbnail','media.details','media.filePath','media.previewPath'])await expect(command({type,id})).rejects.toThrow('不可访问');
 await expect(command({type:'albums.media',id:screenshots.id})).rejects.toThrow('不可访问');expect(await command({type:'access.external',action:'copy',mediaIds:['m1']})).toEqual({ok:true});
 await login();const later=createAlbum(db,'later');addMediaToAlbum(db,later.id,['m3']);await login('user4');expect((await command({type:'media.list'})).map((row:any)=>row.id)).toEqual(['m1']);expect((await command({type:'albums.list'})).some((row:any)=>row.id===later.id)).toBe(false);
});

it('infers old partial parents as navigation and reuses the same administrator thumbnail',async()=>{
 const parent=createAlbum(db,'root'),allowed=createAlbum(db,'allowed'),denied=createAlbum(db,'screenshots');db.prepare('UPDATE albums SET parent_id=? WHERE id IN (?,?)').run(parent.id,allowed.id,denied.id);addMediaToAlbum(db,parent.id,['m1','m2']);addMediaToAlbum(db,allowed.id,['m1']);addMediaToAlbum(db,denied.id,['m2']);const cached=await command({type:'media.thumbnail',id:'m1'});
 const user=await member('user4');await update(user.id,{albumRules:[{albumId:parent.id,view:true,export:true},{albumId:allowed.id,view:true,export:true},{albumId:denied.id,view:false,export:false}]});db.prepare('DELETE FROM settings WHERE key=?').run('security-album-access:'+user.id);
 const account=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id);expect(account.albumAccessMode).toBe('selected');expect(account.albumRules.find((row:any)=>row.albumId===parent.id).navigationOnly).toBe(true);expect(account.albumRules.every((row:any)=>typeof row.view==='boolean'&&typeof row.export==='boolean')).toBe(true);
 await login('user4');expect((await command({type:'media.list'})).map((row:any)=>row.id)).toEqual(['m1']);expect(await command({type:'media.thumbnail',id:'m1'})).toMatchObject({cachePath:cached.cachePath,cached:true,taskId:null});
});

it('starts an empty selected scope closed and updates smart grants with tag membership',async()=>{
 const tag=await command({type:'tags.create',name:'allowed'});setMediaTags(db,'m1',['allowed']);const rule={relation:'AND',tags:[tag.id],notTags:[],excludedMediaIds:[]},preview=await command({type:'smart.preview',rule}),album=await command({type:'smart.save',name:'allowed smart',rule,revision:preview.revision});
 const user=await command({type:'security.create',username:'user4',password:'password-123',albumAccessMode:'selected'});await login('user4');expect(await command({type:'media.list'})).toEqual([]);
 await login();await update(user.id,{albumRules:[{albumId:album.id,view:true,export:false}],permissions:{...rolePresets.family}});await login('user4');expect((await command({type:'media.list'})).map((row:any)=>row.id)).toEqual(['m1']);await expect(command({type:'access.external',action:'copy',mediaIds:['m1']})).rejects.toThrow('交付权限');
 setMediaTags(db,'m2',['allowed']);expect((await command({type:'media.list'})).map((row:any)=>row.id).sort()).toEqual(['m1','m2']);
});
it('couples clipboard/drag to download and export permissions and respects album export bans',async()=>{
 const album=createAlbum(db,'no export');addMediaToAlbum(db,album.id,['m1']);const user=await member();await update(user.id,{permissions:{...rolePresets.family},albumRules:[{albumId:album.id,view:true,export:false}]});await login('viewer');await expect(command({type:'access.external',action:'copy',mediaIds:['m1']})).rejects.toThrow('交付权限');expect(await command({type:'access.external',action:'copy',mediaIds:['m2']})).toEqual({ok:true});await login();await update(user.id,{permissions:{...rolePresets.family,download:false}});await login('viewer');await expect(command({type:'access.external',action:'drag',mediaIds:['m2']})).rejects.toThrow('权限');
});
it('rechecks session revocation, prevents self removal, and requires explicit administrator promotion',async()=>{
 const user=await member(),admin=(await command({type:'security.status'})).user;await expect(command({type:'security.delete',id:admin.id})).rejects.toThrow('当前');await expect(update(admin.id,{enabled:false,role:'admin'})).rejects.toThrow('当前');await expect(update(user.id,{role:'admin'})).rejects.toThrow('明确确认');await command({type:'security.resetPassword',id:user.id,password:'new-password-123'});await expect(login('viewer')).rejects.toThrow('账号或密码');await login('viewer','new-password-123');db.prepare('UPDATE accounts SET enabled=0,auth_version=auth_version+1 WHERE id=?').run(user.id);await expect(command({type:'media.list'})).rejects.toThrow('登录');
});
it('binds jobs to their creator, isolates task history and pauses a batch after permission revocation',async()=>{
 const user=await member();await update(user.id,{permissions:{...rolePresets.family}});await login('viewer');const job=await command({type:'jobs.start',kind:'tags',tagName:'batch',mediaIds:['m1','m2','m3']});for(let i=0;i<100&&service.organization.jobs.isActive(job.id);i++)await new Promise(resolve=>setTimeout(resolve,5));expect((await command({type:'tasks.list'})).map((t:any)=>t.id)).toContain(job.id);await login();const another=await member('other');await login('other');await expect(command({type:'jobs.result',id:job.id})).rejects.toThrow('自己的任务');expect(await command({type:'tasks.list'})).toEqual([]);await login();await update(user.id,{permissions:{...rolePresets.guest}});expect(()=>service.accountAccess.assertJob(job.id,'m1')).toThrow('权限');expect((await command({type:'security.verifyAudit'})).ok).toBe(true);
});
it('preserves append-only audit records and frozen file snapshots after task history is cleared',async()=>{
 await command({type:'media.addTag',id:'m1',tagName:'historic'});const records=await command({type:'security.audit',query:'media.addTag'});expect(records.total).toBe(1);const files=await command({type:'security.auditItems',id:records.items[0].id});expect(files.items[0]).toMatchObject({id:'m1',name:'photo-1.jpg'});await command({type:'tasks.clearHistory'});expect(()=>db.prepare('DELETE FROM security_audit').run()).toThrow('不能删除');expect(()=>db.prepare('UPDATE security_audit SET hash=?').run('fake')).toThrow('不能修改');expect((await command({type:'security.verifyAudit'})).ok).toBe(true);expect(await readFile(path.join(root,'photo-1.jpg'))).toBeTruthy();
});

it('pauses remaining files when permission is revoked during a real batch and still permits cancellation',async()=>{
 const user=await member();await update(user.id,{permissions:{...rolePresets.parent}});await login('viewer');
 let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve),original=service.organization.recycle.put.bind(service.organization.recycle);let started=false;
 vi.spyOn(service.organization.recycle,'put').mockImplementation(async(...args:any[])=>{started=true;await gate;return (original as any)(...args);});
 const job=await command({type:'jobs.start',kind:'delete',mediaIds:['m1','m2','m3']});expect(started).toBe(true);
 db.prepare('UPDATE accounts SET permissions_json=?,policy_version=policy_version+1 WHERE id=?').run(JSON.stringify(rolePresets.guest),user.id);release();
 for(let i=0;i<300&&service.organization.jobs.isActive(job.id);i++)await new Promise(resolve=>setTimeout(resolve,5));
 const result=await command({type:'jobs.result',id:job.id});expect(result.status).toBe('paused');expect(result.processed).toBe(1);expect(result.total).toBe(3);await command({type:'jobs.control',id:job.id,action:'cancel'});expect((await command({type:'jobs.result',id:job.id})).status).toBe('cancelled');
});
it('keeps current accounts and audit history when restoring an older library snapshot',async()=>{
 const backup=await command({type:'backup.create',directory:path.join(root,'backups')});const user=await member();await command({type:'media.addTag',id:'m1',tagName:'after-backup'});const before=(await command({type:'security.audit'})).total;
 const plan=await command({type:'backup.preview',directory:backup.directory});await command({type:'backup.restore',token:plan.token});service.close();db.close();await applyPendingRestore(path.join(root,'test.db'));const restoreResult=JSON.parse(await readFile(path.join(root,'restore-result.json'),'utf8'));expect(restoreResult,restoreResult.error).toMatchObject({ok:true});db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));
 expect((await command({type:'security.status'})).user).toBeNull();await login();expect((await command({type:'security.accounts'})).items.some((item:any)=>item.id===user.id)).toBe(true);expect((await command({type:'security.audit'})).total).toBeGreaterThanOrEqual(before);expect((await command({type:'media.tags',id:'m1'}))).toEqual([]);expect((await command({type:'security.verifyAudit'})).ok).toBe(true);
});
it('rejects a restore missing currently restricted albums before staging and reserves the root name',async()=>{
 const backup=await command({type:'backup.create',directory:path.join(root,'backups')}),album=createAlbum(db,'new private'),user=await member();await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});await expect(command({type:'backup.preview',directory:backup.directory})).rejects.toThrow('受限相册');await expect(command({type:'security.create',username:'root',password:'password-123'})).rejects.toThrow();
});

it('preserves current selected album scope and navigation policy when restoring an older library snapshot',async()=>{
 const parent=createAlbum(db,'root'),child=createAlbum(db,'child');db.prepare('UPDATE albums SET parent_id=? WHERE id=?').run(parent.id,child.id);addMediaToAlbum(db,child.id,['m1']);addMediaToAlbum(db,parent.id,['m1','m2']);
 const backup=await command({type:'backup.create',directory:path.join(root,'scope-backups')}),user=await command({type:'security.create',username:'user4',password:'password-123',albumAccessMode:'selected'});
 await update(user.id,{albumRules:[{albumId:parent.id,view:true,export:false,navigationOnly:true},{albumId:child.id,view:true,export:false}]});
 const plan=await command({type:'backup.preview',directory:backup.directory});await command({type:'backup.restore',token:plan.token});service.close();db.close();await applyPendingRestore(path.join(root,'test.db'));db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));await login();
 const account=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id);expect(account.albumAccessMode).toBe('selected');expect(account.albumRules.find((row:any)=>row.albumId===parent.id).navigationOnly).toBe(true);await login('user4');expect((await command({type:'media.list'})).map((row:any)=>row.id)).toEqual(['m1']);
});

it('expires sessions on the next operation and never stores a durable login token',async()=>{
 (service.security as any).session.expiresAt=Date.now()-1;await expect(command({type:'media.list'})).rejects.toThrow('登录');expect((await command({type:'security.status'})).user).toBeNull();expect(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%session%'").all()).toEqual([]);
});

it('removes restricted task details after access revocation, while still allowing the owner to cancel',async()=>{
 const user=await member();await update(user.id,{permissions:{...rolePresets.family}});await login('viewer');const job=await command({type:'jobs.start',kind:'tags',tagName:'past',mediaIds:['m1']});
 for(let i=0;i<100&&service.organization.jobs.isActive(job.id);i++)await new Promise(resolve=>setTimeout(resolve,5));
 expect((await command({type:'tasks.page'})).items.map((t:any)=>t.id)).toContain(job.id);
 await login();const album=createAlbum(db,'now restricted');addMediaToAlbum(db,album.id,['m1']);await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});await login('viewer');
 expect((await command({type:'tasks.list'})).map((t:any)=>t.id)).not.toContain(job.id);await expect(command({type:'jobs.result',id:job.id})).rejects.toThrow('不可访问');await expect(command({type:'jobs.control',id:job.id,action:'resume'})).rejects.toThrow('不可访问');await command({type:'jobs.control',id:job.id,action:'cancel'});
 await login();await update(user.id,{albumRules:[]});await login('viewer');expect((await command({type:'tasks.list'})).map((t:any)=>t.id)).toContain(job.id);
});
it('blocks adding hidden tag ancestors directly, through aliases, batches and inherited album tags',async()=>{
 const parent=await command({type:'tags.create',name:'hidden parent'}),child=await command({type:'tags.create',name:'hidden child'});await command({type:'tags.edit',id:child.id,name:'hidden child',englishName:'private alias',parentIds:[parent.id]});await command({type:'tags.options',id:parent.id,color:'#112233',group:'',aliases:[],blocked:true});
 const album=createAlbum(db,'inherits hidden');db.prepare('INSERT INTO album_tags(album_id,tag_id) VALUES(?,?)').run(album.id,child.id);const user=await member();await update(user.id,{permissions:{...rolePresets.family}});await login('viewer');
 for(const request of [{type:'media.addTag',id:'m1',tagName:'private alias'},{type:'media.setTags',id:'m1',tagNames:['hidden child']},{type:'jobs.start',kind:'tags',tagName:'hidden child',mediaIds:['m1']},{type:'albums.addMedia',id:album.id,mediaIds:['m1']}])await expect(command(request)).rejects.toThrow('隐藏标签');
 expect((await command({type:'media.list'}))).toHaveLength(3);expect(db.prepare('SELECT * FROM media_tags').all()).toEqual([]);
});
it('hides empty smart albums and admin-only historic jobs after an administrator becomes a member',async()=>{
 const tag=await command({type:'tags.create',name:'only private'});setMediaTags(db,'m1',['only private']);const rule={relation:'AND',tags:[tag.id],notTags:[],excludedMediaIds:[]},preview=await command({type:'smart.preview',rule}),smart=await command({type:'smart.save',name:'filtered smart',rule,revision:preview.revision});
 const privateAlbum=createAlbum(db,'private source');addMediaToAlbum(db,privateAlbum.id,['m1']);const user=await member();await update(user.id,{role:'admin',confirmAdmin:true});await login('viewer');
 const actor=(service.security as any).principal();await service.security.run(actor,{type:'test.audit'},async()=>db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES('old-admin','geo','completed','{}')").run());
 await login();await update(user.id,{role:'member',albumRules:[{albumId:privateAlbum.id,view:false,export:false}]});await login('viewer');
 expect((await command({type:'albums.list'})).some((album:any)=>album.id===smart.id)).toBe(false);expect((await command({type:'tasks.list'})).map((task:any)=>task.id)).not.toContain('old-admin');await expect(command({type:'jobs.result',id:'old-admin'})).rejects.toThrow('不可访问');
});

it('turns sign-in off with administrator verification, keeps data and restores the original policy when re-enabled',async()=>{
 const album=createAlbum(db,'retained private');addMediaToAlbum(db,album.id,['m1']);const user=await member();await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});
 await command({type:'media.addTag',id:'m2',tagName:'retained tag'});const accounts=db.prepare('SELECT id,password_hash,permissions_json FROM accounts ORDER BY id').all(),acl=db.prepare('SELECT * FROM account_album_acl').all();
 await expect(command({type:'security.disable',password:'wrong-password'})).rejects.toThrow('账号或密码');expect((await command({type:'security.status'})).enabled).toBe(true);
 const off=await command({type:'security.disable',password:'password-123'});expect(off).toMatchObject({enabled:false,configured:true,user:{id:'local'}});expect((await command({type:'media.list'}))).toHaveLength(3);
 expect(db.prepare('SELECT id,password_hash,permissions_json FROM accounts ORDER BY id').all()).toEqual(accounts);expect(db.prepare('SELECT * FROM account_album_acl').all()).toEqual(acl);expect((await command({type:'media.tags',id:'m2'}))[0].name).toBe('retained tag');
 for(const request of [{type:'security.setup',username:'new-admin',password:'new-password-123'},{type:'security.create',username:'hijack',password:'new-password-123'},{type:'security.resetPassword',id:user.id,password:'new-password-123'},{type:'security.accounts'}])await expect(command(request)).rejects.toThrow(/重新启用/);
 await expect(command({type:'security.enable',username:'viewer',password:'password-123'})).rejects.toThrow('管理员');await expect(command({type:'security.enable',username:'admin',password:'wrong-password'})).rejects.toThrow('账号或密码');expect((await command({type:'security.status'})).enabled).toBe(false);
 expect((await command({type:'security.enable',username:'admin',password:'password-123'})).user.username).toBe('admin');expect((await command({type:'security.verifyAudit'})).ok).toBe(true);const actions=db.prepare("SELECT action FROM security_audit WHERE result='success'").all() as {action:string}[];expect(actions.map(row=>row.action)).toContain('security.disable');expect(actions.map(row=>row.action)).toContain('security.enable');
 await login('viewer');expect((await command({type:'media.list'})).map((item:any)=>item.id)).not.toContain('m1');await expect(command({type:'security.disable',password:'password-123'})).rejects.toThrow('管理员');
});
it('persists the disabled setting across real service restarts and keeps legacy accounts enabled by default',async()=>{
 db.prepare("DELETE FROM settings WHERE key='security-login-enabled'").run();expect((await command({type:'security.status'})).enabled).toBe(true);
 await command({type:'security.disable',password:'password-123'});service.close();db.close();db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));
 expect((await command({type:'security.status'}))).toMatchObject({enabled:false,configured:true,user:{id:'local'}});expect((await command({type:'media.list'}))).toHaveLength(3);
 await command({type:'security.enable',username:'admin',password:'password-123'});service.close();db.close();db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));expect((await command({type:'security.status'}))).toMatchObject({enabled:true,configured:true,user:null});await expect(command({type:'media.list'})).rejects.toThrow('登录');await login();
});
it('keeps login throttling on re-enable and never writes verification passwords into audit',async()=>{
 await command({type:'security.disable',password:'password-123'});for(let i=0;i<5;i++)await expect(command({type:'security.enable',username:'admin',password:'wrong-password'})).rejects.toThrow('账号或密码');
 await expect(command({type:'security.enable',username:'admin',password:'password-123'})).rejects.toThrow('5分钟');expect((await command({type:'security.status'})).enabled).toBe(false);expect(JSON.stringify(db.prepare('SELECT * FROM security_audit').all())).not.toMatch(/password-123|wrong-password|password_hash/);
});
it('rejects switching while work is running and checks again after asynchronous password verification',async()=>{
 db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES('busy-switch','scan','running','{}')").run();await expect(command({type:'security.disable',password:'password-123'})).rejects.toThrow('任务');db.prepare("DELETE FROM tasks WHERE id='busy-switch'").run();
 const pending=command({type:'security.disable',password:'password-123'});db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES('busy-switch','scan','running','{}')").run();await expect(pending).rejects.toThrow('任务');expect((await command({type:'security.status'})).enabled).toBe(true);db.prepare("DELETE FROM tasks WHERE id='busy-switch'").run();await command({type:'security.disable',password:'password-123'});
 db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES('busy-switch','scan','running','{}')").run();await expect(command({type:'security.enable',username:'admin',password:'password-123'})).rejects.toThrow('任务');expect((await command({type:'security.status'})).enabled).toBe(false);
});
it('preserves the current sign-in mode when restoring a backup taken in the opposite mode',async()=>{
 const backups=path.join(root,'backups'),on=await command({type:'backup.create',directory:backups});await command({type:'security.disable',password:'password-123'});const off=await command({type:'backup.create',directory:backups});
 async function restore(directory:string){const plan=await command({type:'backup.preview',directory});await command({type:'backup.restore',token:plan.token});service.close();db.close();await applyPendingRestore(path.join(root,'test.db'));db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));}
 await restore(on.directory);expect((await command({type:'security.status'})).enabled).toBe(false);await command({type:'security.enable',username:'admin',password:'password-123'});await restore(off.directory);expect((await command({type:'security.status'}))).toMatchObject({enabled:true,user:null});await login();expect((await command({type:'security.verifyAudit'})).ok).toBe(true);
});
it('invalidates older local operations across an off/on/off cycle and prevents duplicate switching',async()=>{
 await command({type:'security.disable',password:'password-123'});const actor=service.security.principal(),pending=command({type:'security.enable',username:'admin',password:'password-123'});await expect(command({type:'security.enable',username:'admin',password:'password-123'})).rejects.toThrow('处理中');await pending;await command({type:'security.disable',password:'password-123'});expect(()=>service.security.assertCurrent(actor)).toThrow('权限已变化');
});

it('keeps reusable permission profiles separate from account grants and remembers the selected custom profile',async()=>{
 const user=await member();const profiles=await command({type:'security.profiles'});expect(profiles.items.map((p:any)=>p.id)).toEqual(['builtin:parent','builtin:family','builtin:guest']);
 const profile=await command({type:'security.saveProfile',name:'工作协作者',permissions:{...rolePresets.family}});await update(user.id,{permissions:profile.permissions,permissionProfileId:profile.id});let account=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id);expect(account.permissionProfileId).toBe(profile.id);const version=account.version;
 await command({type:'security.saveProfile',id:profile.id,name:'同事',permissions:profile.permissions});account=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id);expect(account.permissionProfileId).toBe(profile.id);
 await command({type:'security.saveProfile',id:profile.id,name:'同事',permissions:{...rolePresets.guest}});account=(await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id);expect(account.permissions).toEqual(rolePresets.family);expect(account.version).toBe(version);expect(account.permissionProfileId).toBe('builtin:family');await expect(update(user.id,{permissions:rolePresets.family,permissionProfileId:profile.id})).rejects.toThrow('方案已变化');
 await command({type:'security.deleteProfile',id:profile.id});expect((await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id).permissions).toEqual(rolePresets.family);expect((await command({type:'security.verifyAudit'})).ok).toBe(true);
});
it('protects built-in profiles, normalized unique names and administrator-only profile management',async()=>{
 await expect(command({type:'security.saveProfile',id:'builtin:guest',name:'changed',permissions:rolePresets.parent})).rejects.toThrow('不能覆盖');await expect(command({type:'security.deleteProfile',id:'builtin:guest'})).rejects.toThrow('不能删除');await expect(command({type:'security.saveProfile',name:'Ｇｕｅｓｔ',permissions:rolePresets.parent})).rejects.toThrow('名称已存在');
 await command({type:'security.saveProfile',name:'Team',permissions:rolePresets.guest});await expect(command({type:'security.saveProfile',name:' ｔｅａｍ ',permissions:rolePresets.guest})).rejects.toThrow('名称已存在');
 await member();await login('viewer');for(const request of [{type:'security.profiles'},{type:'security.saveProfile',name:'elevate',permissions:rolePresets.parent},{type:'security.deleteProfile',id:'builtin:guest'}])await expect(command(request)).rejects.toThrow('管理员');
});
it('uses display names for presentation while keeping sign-in identities stable and both names in audit',async()=>{
 const user=await command({type:'security.create',username:'family-user',displayName:'儿子',password:'password-123'});await update(user.id,{displayName:'小明',permissions:rolePresets.family});await login('family-user');expect((await command({type:'security.status'})).user).toMatchObject({username:'family-user',displayName:'小明'});await command({type:'media.addTag',id:'m1',tagName:'显示名审计'});await login();
 const record=(await command({type:'security.audit',query:'显示名审计'})).items[0];expect(record.actor_name).toBe('小明');expect(JSON.parse(record.detail_json).actorLogin).toBe('family-user');expect((await command({type:'security.verifyAudit'})).ok).toBe(true);
 await expect(login('小明')).rejects.toThrow('账号或密码');expect((await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id).username).toBe('family-user');
});
it('preserves current profile definitions, account bindings and display names when restoring an older backup',async()=>{
 const user=await member(),backup=await command({type:'backup.create',directory:path.join(root,'backups')}),profile=await command({type:'security.saveProfile',name:'工作组',permissions:rolePresets.family});await update(user.id,{displayName:'同事甲',permissions:profile.permissions,permissionProfileId:profile.id});
 const plan=await command({type:'backup.preview',directory:backup.directory});await command({type:'backup.restore',token:plan.token});service.close();db.close();await applyPendingRestore(path.join(root,'test.db'));db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));await login();
 expect((await command({type:'security.profiles'})).items.some((item:any)=>item.id===profile.id)).toBe(true);expect((await command({type:'security.accounts'})).items.find((row:any)=>row.id===user.id)).toMatchObject({displayName:'同事甲',permissionProfileId:profile.id,permissions:rolePresets.family});
});
it('migrates legacy account names without changing sign-in and restores from a pre-display-name current database',async()=>{
 const backup=await command({type:'backup.create',directory:path.join(root,'backups')}),plan=await command({type:'backup.preview',directory:backup.directory});await command({type:'backup.restore',token:plan.token});service.close();db.exec('ALTER TABLE accounts DROP COLUMN display_name');db.prepare('DELETE FROM schema_migrations WHERE version=15').run();db.prepare('INSERT OR IGNORE INTO schema_migrations(version) VALUES(14)').run();db.close();
 await applyPendingRestore(path.join(root,'test.db'));db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));await login();expect((await command({type:'security.status'})).user).toMatchObject({username:'admin',displayName:'admin'});
 service.close();db.exec('ALTER TABLE accounts DROP COLUMN display_name');db.prepare('DELETE FROM schema_migrations WHERE version=15').run();db.close();db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));await login();expect((await command({type:'security.accounts'})).items[0].displayName).toBe('admin');
});

it('binds remembered-password authentication to account identity and password version',async()=>{
 const stamp=await command({type:'security.sessionStamp'});await command({type:'security.resetPassword',id:stamp.accountId,password:'password-123'});await expect(command({type:'security.login',username:'admin',password:'password-123',expectedAccountId:stamp.accountId,expectedAuthVersion:stamp.authVersion})).rejects.toThrow('账号或密码');expect((await command({type:'security.status'})).user).toBeNull();await login();const fresh=await command({type:'security.sessionStamp'});await command({type:'security.logout'});expect((await command({type:'security.login',username:'admin',password:'password-123',expectedAccountId:fresh.accountId,expectedAuthVersion:fresh.authVersion})).user.username).toBe('admin');
 await command({type:'security.logout'});await expect(command({type:'security.sessionStamp'})).rejects.toThrow('登录');
});


it('allows members to delete only themselves, clears the session and ACL, and preserves library and audit data',async()=>{
 const user=await member(),another=await member('other');const album=createAlbum(db,'kept-album');addMediaToAlbum(db,album.id,['m1']);
 await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});await login('viewer');
 await expect(command({type:'security.delete',id:another.id})).rejects.toThrow('只能删除自己的账号');
 expect(await command({type:'security.delete',id:user.id})).toEqual({ok:true});expect((await command({type:'security.status'})).user).toBeNull();
 await expect(command({type:'media.list'})).rejects.toThrow('登录');await expect(login('viewer')).rejects.toThrow('账号或密码');await login();
 expect((await command({type:'media.list'}))).toHaveLength(3);expect(db.prepare('SELECT * FROM album_media WHERE album_id=?').all(album.id)).toHaveLength(1);
 expect(db.prepare('SELECT * FROM account_album_acl WHERE account_id=?').all(user.id)).toHaveLength(0);expect((await command({type:'security.audit',query:'security.delete',result:'success'})).total).toBe(1);expect((await command({type:'security.verifyAudit'})).ok).toBe(true);
});
it('protects the original primary administrator across restarts while allowing another administrator to delete themselves',async()=>{
 const primary=(await command({type:'security.status'})).user;expect(primary.primaryAdmin).toBe(true);
 const second=await command({type:'security.create',username:'second-admin',displayName:'Other admin',password:'password-123',role:'admin',confirmAdmin:true});
 await expect(command({type:'security.delete',id:primary.id})).rejects.toThrow('主管理员');
 service.close();db.close();db=openDatabase(path.join(root,'test.db'));service=new LibraryService(db,path.join(root,'cache'));await login();expect((await command({type:'security.status'})).user.primaryAdmin).toBe(true);
 await login('second-admin');expect((await command({type:'security.status'})).user.primaryAdmin).toBe(false);await command({type:'security.delete',id:second.id});expect((await command({type:'security.status'})).user).toBeNull();
 await login();expect((await command({type:'security.accounts'})).items).toHaveLength(1);await command({type:'security.disable',password:'password-123'});expect((await command({type:'security.status'})).enabled).toBe(false);
});

it('serves cached thumbnails to a permitted member and revokes the same URLs after policy changes',async()=>{
 const cached=await command({type:'media.thumbnail',id:'m1'}),album=createAlbum(db,'permitted');addMediaToAlbum(db,album.id,['m1']);const user=await member();
 await update(user.id,{albumRules:[{albumId:album.id,view:true,export:false}]});await login('viewer');
 expect((await command({type:'albums.media',id:album.id})).map((item:any)=>item.id)).toEqual(['m1']);expect((await command({type:'media.thumbnail',id:'m1'})).cachePath).toBe(cached.cachePath);expect((await command({type:'media.previewPath',id:'m1'})).cachePath).toBeTruthy();
 await login();await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});await login('viewer');await expect(command({type:'media.thumbnail',id:'m1'})).rejects.toThrow('不可访问');expect((await command({type:'media.list'})).map((item:any)=>item.id)).not.toContain('m1');await command({type:'security.logout'});expect((await command({type:'security.status'})).user).toBeNull();
});
it('reuses indexed member ACL sets and rebuilds them after tag membership changes, never on cache bookkeeping',async()=>{
 const tag=await command({type:'tags.create',name:'benchmark restricted'}),album=createAlbum(db,'benchmark smart');db.prepare('INSERT INTO smart_albums(album_id,rule_json) VALUES(?,?)').run(album.id,JSON.stringify({relation:'AND',tags:[tag.id],notTags:[],excludedMediaIds:[]}));
 db.transaction(()=>{const insert=db.prepare(`INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',10,1,?)`);for(let i=0;i<3000;i++)insert.run('bench'+i,path.join(root,'bench'+i+'.jpg'),'bench'+i+'.jpg','bench'+i);})();
 const user=await member();await update(user.id,{albumRules:[{albumId:album.id,view:false,export:false}]});await login('viewer');const reader=service.accountAccess.reader(service.security.principal()),rebuild=vi.spyOn(reader.db,'exec');
 for(let i=0;i<40;i++)expect(reader.visible('bench'+i)).toBe(true);expect(rebuild).not.toHaveBeenCalled();
 setMediaTags(db,'bench0',['benchmark restricted']);expect(reader.visible('bench0')).toBe(false);expect(rebuild).toHaveBeenCalled();rebuild.mockClear();expect(reader.visible('bench1')).toBe(true);expect(rebuild).not.toHaveBeenCalled();expect(reader.db.pragma('query_only',{simple:true})).toBe(1);expect(()=>reader.db.prepare(`DELETE FROM main.media WHERE id='bench1'`).run()).toThrow();
});

it('invalidates warmed account catalogs on hidden, directory, tag and vault visibility changes without rescanning',async()=>{
 const album=createAlbum(db,'allowed');addMediaToAlbum(db,album.id,['m1','m2','m3']);setMediaTags(db,'m1',['unique-vault-tag']);setMediaTags(db,'m2',['hidden-label']);const user=await command({type:'security.create',username:'user4',password:'password-123',albumAccessMode:'selected'});await update(user.id,{albumRules:[{albumId:album.id,view:true,export:false}]});await login('user4');
 const reader=service.accountAccess.reader(service.security.principal());expect(reader.visible('m1')).toBe(true);expect((await command({type:'tags.list'})).map((row:any)=>row.name)).toContain('unique-vault-tag');
 db.prepare("INSERT INTO vault_items(id,source_media_id,source_path_hash,metadata,state) VALUES('staged','m1','unused','unused','importing')").run();expect(reader.visible('m1')).toBe(false);expect((await command({type:'tags.list'})).map((row:any)=>row.name)).not.toContain('unique-vault-tag');
 const rebuild=vi.spyOn(reader.db,'exec');db.prepare("UPDATE vault_items SET metadata='changed',state='sealed' WHERE id='staged'").run();expect(reader.visible('m2')).toBe(true);expect(rebuild).not.toHaveBeenCalled();
 db.prepare("DELETE FROM vault_items WHERE id='staged'").run();expect(reader.visible('m1')).toBe(true);expect(rebuild).toHaveBeenCalled();rebuild.mockRestore();
 hideMedia(db,'m1');expect(reader.visible('m1')).toBe(false);expect((await command({type:'tags.list'})).map((row:any)=>row.name)).not.toContain('unique-vault-tag');
 const tag=(db.prepare("SELECT id FROM tags WHERE name='hidden-label'").get() as {id:string}).id;db.prepare('INSERT INTO tag_catalog_hidden(tag_id) VALUES(?)').run(tag);expect((await command({type:'media.cardTags',mediaIds:['m2']})).m2).toEqual([]);
 db.prepare('DELETE FROM tag_catalog_hidden WHERE tag_id=?').run(tag);expect((await command({type:'media.cardTags',mediaIds:['m2']})).m2[0].name).toBe('hidden-label');
 const library=addLibraryRoot(db,root);db.prepare('INSERT INTO hidden_directories(root_id) VALUES(?)').run(library.id);expect(await command({type:'media.list'})).toEqual([]);db.prepare('DELETE FROM hidden_directories WHERE root_id=?').run(library.id);expect(reader.visible('m2')).toBe(true);
});

it('lets a member log out while a large album catalog is being read and cancels the old read',async()=>{
 db.transaction(()=>{for(let i=0;i<150;i++){const album=createAlbum(db,'catalog-'+i);addMediaToAlbum(db,album.id,['m1','m2']);}})();
 await member();await login('viewer');let settled=false;const reading=command({type:'albums.list'}).then(value=>({value}),error=>({error})).finally(()=>{settled=true;});
 expect(settled).toBe(false);await command({type:'security.logout'});expect((await command({type:'security.status'})).user).toBeNull();
 const result=await reading;expect(result).toHaveProperty('error');expect(String((result as any).error)).toMatch(/账号|权限|登录/);
 await login();expect((await command({type:'albums.list'}))).toHaveLength(150);
});
it('reuses member album summaries until library content changes',async()=>{
 const album=createAlbum(db,'cached member catalog');addMediaToAlbum(db,album.id,['m1']);await member();await login('viewer');const reader=service.accountAccess.reader(service.security.principal()),first=await reader.albums();expect(first[0].mediaCount).toBe(1);
 const queries=vi.spyOn(reader.db,'prepare');expect(await reader.albums()).toBe(first);expect(queries.mock.calls.some(([sql])=>String(sql).includes('SUM(m.size_bytes)'))).toBe(false);queries.mockRestore();
 addMediaToAlbum(db,album.id,['m2']);const next=await reader.albums();expect(next).not.toBe(first);expect(next[0].mediaCount).toBe(2);
});

it('reuses the current member filmstrip order but invalidates it on scope and hidden changes',async()=>{
 const album=createAlbum(db,'filmstrip');addMediaToAlbum(db,album.id,['m1','m2']);await member();await login('viewer');const reader=service.accountAccess.reader(service.security.principal()),source={scope:'album',id:album.id,query:'',sortBy:'fileTime',sort:'asc'},read=()=>reader.read({type:'media.playlist',source}).value;
 const first=read();expect(first).toHaveLength(2);expect(read()).toBe(first);hideMedia(db,'m1');expect(read()).toEqual(['m2']);
 expect(reader.read({type:'media.playlist',source:{scope:'library',query:''}}).value).toHaveLength(2);expect(read()).toEqual(['m2']);
});

it('shows permitted auto-generated directory albums and their original cached thumbnails',async()=>{
 const library=addLibraryRoot(db,root,'directory album');saveDirectoryConfiguration(db,library.id,{autoAlbums:true,hierarchy:true,rules:[{relativePath:'',name:'directory tag'}]});
 for(const media of db.prepare('SELECT id,absolute_path AS path FROM media').all() as {id:string;path:string}[])applyDirectoryRules(db,media.id,media.path);
 const before=await command({type:'albums.list'}),album=before.find((row:any)=>row.name==='directory album');expect(album.mediaCount).toBe(3);const cached=await command({type:'media.thumbnail',id:'m1'});const user=await member();await update(user.id,{albumRules:[{albumId:album.id,view:true,export:false}]});await login('viewer');
 const rows=await command({type:'albums.list'});expect(rows.find((row:any)=>row.id===album.id)).toMatchObject({mediaCount:3,coverMode:'auto'});expect((await command({type:'albums.media',id:album.id}))).toHaveLength(3);expect((await command({type:'media.thumbnail',id:'m1'})).cachePath).toBe(cached.cachePath);
});

it('promotes a permitted visible child to the overview when its hidden parent is outside the account catalog',async()=>{
 const folder=await command({type:'albums.folder',name:'hidden organizer'}),child=await command({type:'albums.edit',name:'visible child',parentId:folder.id,tagIds:[]});await command({type:'albums.addMedia',id:child.id,mediaIds:['m1']});db.prepare('INSERT INTO album_privacy(album_id,hidden) VALUES(?,?)').run(folder.id,1);db.prepare('INSERT INTO album_privacy(album_id,hidden) VALUES(?,?)').run(child.id,0);
 const user=await member();await update(user.id,{albumRules:[{albumId:child.id,view:true,export:false}]});await login('viewer');const rows=await command({type:'albums.list'});expect(rows.some((row:any)=>row.id===folder.id)).toBe(false);expect(rows.find((row:any)=>row.id===child.id)).toMatchObject({parentId:null,mediaCount:1});expect((await command({type:'media.thumbnail',id:'m1'})).cachePath).toBeTruthy();
});

it('writes diagnostic stages only for user4 without exposing another account or private command data',async()=>{
 service.close();const events:any[]=[];service=new LibraryService(db,path.join(root,'cache'),{diagnosticSink:event=>events.push(event)});await login();await member('user4');await member('other-member');await login('other-member');await command({type:'media.list'});expect(events).toEqual([]);
 await login('user4');await command({type:'media.list'});await command({type:'media.thumbnail',id:'m1'});expect(events.some(event=>event.command==='media.list'&&event.state==='done'&&event.count===3)).toBe(true);expect(events.some(event=>event.phase==='visible-media')).toBe(true);expect(events.every(event=>event.account==='user4')).toBe(true);expect(JSON.stringify(events)).not.toMatch(/other-member|absolutePath|photo-1|password-123|mediaIds/);
 await command({type:'security.logout'});const count=events.length;await login('other-member');await command({type:'albums.list'});await command({type:'media.thumbnail',id:'m2'});expect(events).toHaveLength(count);
});

it('does not wait for Windows visibility synchronization on read-only settings, tasks or media previews',async()=>{
 service.close();service=new LibraryService(db,path.join(root,'cache'),{maintenanceOnly:true});await login();
 const flush=vi.spyOn(service as any,'flushWindowsSync').mockResolvedValue(undefined);
 await command({type:'organization.settings'});await command({type:'tasks.page'});expect((await command({type:'media.previewPath',id:'m1'})).cachePath).toBeTruthy();expect(flush).not.toHaveBeenCalled();
 await command({type:'media.hide',id:'m2'});expect(flush).toHaveBeenCalledTimes(1);
 const tag=await command({type:'tags.create',name:'privacy action'});flush.mockClear();await command({type:'tags.setPrivacy',id:tag.id,hidden:true,catalogHidden:true});expect(flush).toHaveBeenCalledTimes(1);
});
