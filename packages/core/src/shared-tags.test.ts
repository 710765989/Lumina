import {randomUUID} from 'node:crypto';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {mkdtemp,mkdir,rm,readdir,copyFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {openDatabase,closeDatabase,type LuminaDatabase} from '@lumina/storage';
import {matchesSearch,tagLabel,tagOccurrences,tagColors} from '@lumina/contracts';
import {LibraryService} from './service.js';
import {userErrorMessage} from '@lumina/contracts';
let db:LuminaDatabase,service:LibraryService,temp:string,media:any[];
const command=(input:unknown):Promise<any>=>service.handle(input);
it('persists selected tag paths through queued edits and removes one branch without affecting another',async()=>{
 const A=await command({type:'tags.create',name:'路径甲'}),B=await command({type:'tags.create',name:'路径乙'}),a=await command({type:'tags.create',name:'共享子标签',parentIds:[A.id,B.id]});
 const id=media[0].id;
 await finishTask((await command({type:'jobs.start',kind:'tags',mediaIds:[id],tagName:a.name??'共享子标签',pathIds:[A.id,a.id]})).id);
 expect(await command({type:'media.search',query:'',tagNames:['路径乙']})).toEqual([]);
 expect((await command({type:'media.tagSummary',mediaIds:[id]})).filter((row:any)=>!row.inherited)).toMatchObject([{pathIds:[A.id,a.id],count:1}]);
 await command({type:'media.addTag',id,tagName:'共享子标签',pathIds:[B.id,a.id]});
 await finishTask((await command({type:'jobs.start',kind:'tags',mediaIds:[id],tagName:'路径甲',pathIds:[A.id],tagAction:'remove',tagBranch:true})).id);
 expect((await command({type:'media.tagSummary',mediaIds:[id]})).filter((row:any)=>!row.inherited)).toMatchObject([{pathIds:[B.id,a.id]}]);
 const fresh=await command({type:'jobs.start',kind:'tags',mediaIds:media.map(item=>item.id),tagName:'新建的根标签',resolveTagPath:true});await finishTask(fresh.id);
 const payload=JSON.parse((db.prepare('SELECT payload_json FROM tasks WHERE id=?').get(fresh.id) as any).payload_json);expect(payload.options.pathIds).toHaveLength(1);
 expect((await command({type:'media.tagSummary',mediaIds:media.map(item=>item.id)})).find((row:any)=>row.name==='新建的根标签')).toMatchObject({legacy:false,count:3});
});
async function finishTask(id:string){for(let i=0;i<1000;i++){const job=await command({type:'jobs.result',id});if(!job.active && ['completed','failed'].includes(job.status)){expect(job.status).toBe('completed');return job;}await new Promise(resolve=>setTimeout(resolve,10));}throw new Error('task timeout');}
beforeEach(async()=>{temp=path.join(os.tmpdir(),'lumina-shared-tags-'+randomUUID());await mkdir(temp);const fixtures=path.join(temp,'fixtures');await mkdir(fixtures);for(let i=0;i<3;i++)await sharp({create:{width:64+i,height:48,channels:3,background:'blue'}}).jpeg().toFile(path.join(fixtures,`sample-${i}.jpg`));db=openDatabase(path.join(temp,'library.db'));service=new LibraryService(db,path.join(temp,'cache'));await command({type:'roots.addAndScan',absolutePath:fixtures});media=await command({type:'media.list'});});
afterEach(async()=>{service.close();closeDatabase(db);await rm(temp,{recursive:true,force:true,maxRetries:4});});
it('deletes a manually selected representative and requires acknowledgement before deleting an entire duplicate group',async()=>{
 await copyFile(media[0].absolutePath,path.join(temp,'fixtures','copy-a.jpg'));await copyFile(media[0].absolutePath,path.join(temp,'fixtures','copy-b.jpg'));await command({type:'roots.scan',id:(await command({type:'roots.list'}))[0].id});await finishTask((await command({type:'jobs.start',kind:'duplicates'})).id);
 const [group]=await command({type:'duplicates.list'}),keepIds=[group[0].id];const selected=await command({type:'duplicates.cleanupPreview',keepIds,removeIds:keepIds});expect(selected.mediaIds).toEqual(keepIds);expect(selected.groups[0].keep.id).not.toBe(keepIds[0]);expect(selected.keepCount).toBe(2);
 const removeIds=group.map((row:any)=>row.id),plan=await command({type:'duplicates.cleanupPreview',keepIds,removeIds});expect(plan).toMatchObject({emptyGroups:1,keepCount:0});expect(plan.groups[0].keep).toBeNull();
 await expect(command({type:'duplicates.validateCleanup',keepIds,removeIds,revision:plan.revision})).rejects.toThrow('不保留任何文件');await expect(command({type:'jobs.start',kind:'delete',mediaIds:removeIds,cleanup:{kind:'duplicates',keepIds,removeIds,revision:plan.revision}})).rejects.toThrow('不保留任何文件');expect(await command({type:'trash.list'})).toHaveLength(0);
 await command({type:'duplicates.validateCleanup',keepIds,removeIds,revision:plan.revision,allowDeleteAll:true});await finishTask((await command({type:'jobs.start',kind:'delete',deleteMode:'software',mediaIds:removeIds,cleanup:{kind:'duplicates',keepIds,removeIds,revision:plan.revision,allowDeleteAll:true}})).id);expect(await command({type:'trash.list'})).toHaveLength(3);await finishTask((await command({type:'jobs.start',kind:'restore',mediaIds:removeIds})).id);expect(await command({type:'trash.list'})).toHaveLength(0);
});
it('honors explicit similar selections, optionally protects the largest file, and confirms whole-group deletion',async()=>{
 await finishTask((await command({type:'jobs.start',kind:'similar'})).id);const result=await command({type:'similar.list'}),group=result.groups[0],removeIds=group.items.map((row:any)=>row.id);expect(removeIds.length).toBeGreaterThan(1);
 const one=await command({type:'similar.cleanupPreview',keepLargest:false,removeIds:[group.representativeId]});expect(one.mediaIds).toEqual([group.representativeId]);expect(one.keepCount).toBe(removeIds.length-1);
 const plan=await command({type:'similar.cleanupPreview',keepLargest:false,removeIds});expect(plan).toMatchObject({emptyGroups:1,keepCount:0});await expect(command({type:'similar.validateCleanup',keepLargest:false,removeIds,revision:plan.revision})).rejects.toThrow('不保留任何文件');
 await expect(command({type:'jobs.start',kind:'delete',mediaIds:removeIds,cleanup:{kind:'similar',keepLargest:false,removeIds,revision:plan.revision}})).rejects.toThrow('不保留任何文件');const protectedPlan=await command({type:'similar.cleanupPreview',keepLargest:true,removeIds});expect(protectedPlan.emptyGroups).toBe(0);expect(protectedPlan.keepCount).toBe(1);expect(protectedPlan.mediaIds).toHaveLength(removeIds.length-1);
 await finishTask((await command({type:'jobs.start',kind:'delete',deleteMode:'software',mediaIds:removeIds,cleanup:{kind:'similar',keepLargest:false,removeIds,revision:plan.revision,allowDeleteAll:true}})).id);expect(await command({type:'trash.list'})).toHaveLength(removeIds.length);
});
it('assigns a palette color once, preserving shared labels, custom colors and restarts',async()=>{
 const parent=await command({type:'tags.create',name:'颜色父'}),tag=await command({type:'tags.create',name:'随机颜色'});const row=(await command({type:'tags.list'})).find((row:any)=>row.id===tag.id);expect(tagColors.some(color=>color.value===row.color)).toBe(true);
 await command({type:'tags.create',name:'随机颜色',parentId:parent.id});await command({type:'media.addTag',id:media[0].id,tagName:'随机颜色'});expect((await command({type:'tags.list'})).find((row:any)=>row.id===tag.id).color).toBe(row.color);
 await command({type:'tags.options',id:tag.id,color:'#123abc',group:'',aliases:[],blocked:false});service.close();closeDatabase(db);db=openDatabase(path.join(temp,'library.db'));service=new LibraryService(db);await command({type:'media.addTag',id:media[1].id,tagName:'随机颜色'});expect((await command({type:'tags.list'})).find((row:any)=>row.id===tag.id).color).toBe('#123abc');
});
it('sorts complete ordinary/smart album and tag scopes with stable pages and matching playback order',async()=>{
 const tag=await command({type:'tags.create',name:'浏览排序'}),album=await command({type:'albums.create',name:'普通排序'});for(let i=0;i<3;i++){await command({type:'media.addTag',id:media[i].id,tagName:'浏览排序'});db.prepare('UPDATE media SET modified_at_ms=?,captured_at_ms=? WHERE id=?').run(1000*(i+1),i===1?null:10000*(3-i),media[i].id);}await command({type:'albums.addMedia',id:album.id,mediaIds:media.map(row=>row.id)});
 const rule={relation:'AND',tags:[tag.id],notTags:[]},preview=await command({type:'smart.preview',rule}),smart=await command({type:'smart.save',name:'智能排序',rule,revision:preview.revision});
 for(const sortBy of ['fileTime','capturedAt','name','size'])for(const sort of ['asc','desc']){const expected=(await command({type:'media.list',sortBy,sort})).map((row:any)=>row.id);for(const scope of [{type:'albums.media',id:album.id,source:'album'},{type:'albums.media',id:smart.id,source:'album'},{type:'tags.media',id:tag.id,source:'tag'}]){const options={type:scope.type,id:scope.id,sortBy,sort};const a=await command({...options,limit:2}),b=await command({...options,limit:2,offset:2});expect([...a,...b].map(row=>row.id)).toEqual(expected);expect(await command({type:'media.playlist',source:{scope:scope.source,id:scope.id,sortBy,sort}})).toEqual(expected);}}
});
it('tags a whole root including nested, hidden and disabled media without crossing sibling paths or recycle entries',async()=>{
 const [root]=await command({type:'roots.list'}),nested=path.join(temp,'fixtures','nested'),sibling=path.join(temp,'fixtures-extra');await mkdir(nested);await mkdir(sibling);await copyFile(media[0].absolutePath,path.join(nested,'child.jpg'));await copyFile(media[0].absolutePath,path.join(sibling,'sibling.jpg'));await command({type:'roots.scan',id:root.id});await command({type:'roots.addAndScan',absolutePath:sibling});const [outside]=await command({type:'media.search',query:'sibling.jpg'});
 await command({type:'media.hide',id:media[0].id});await command({type:'trash.put',mediaIds:[media[1].id]});await command({type:'roots.setEnabled',id:root.id,enabled:false});const ids=await command({type:'roots.mediaIds',id:root.id});expect(ids).toHaveLength(3);expect(ids).toContain(media[0].id);expect(ids).not.toContain(media[1].id);expect(ids).not.toContain(outside.id);
 await expect(command({type:'jobs.start',kind:'tags',rootId:root.id,mediaIds:[outside.id],tagName:'目录批量'})).rejects.toThrow('范围');const job=await command({type:'jobs.start',kind:'tags',rootId:root.id,mediaIds:ids,tagName:'目录批量'});const done=await finishTask(job.id);expect(done.info.rootPath).toBe(root.absolutePath);for(const id of ids)expect((await command({type:'media.tags',id})).some((row:any)=>row.name==='目录批量')).toBe(true);expect((await command({type:'media.tags',id:outside.id})).some((row:any)=>row.name==='目录批量')).toBe(false);
 await finishTask((await command({type:'jobs.start',kind:'tags',rootId:root.id,mediaIds:ids,tagName:'目录批量',tagAction:'remove'})).id);for(const id of ids)expect(await command({type:'media.tags',id})).toHaveLength(0);
});
it('counts all recycle entries beyond the loaded page, including hidden and disabled sources',async()=>{
 expect(await command({type:'trash.stats'})).toEqual({expired:0,total:0,sizeBytes:0});
 const chosen=media.slice(0,2),sizeBytes=chosen.reduce((sum,item)=>sum+item.sizeBytes,0);
 expect((await command({type:'trash.put',mediaIds:chosen.map(item=>item.id)})).every((item:any)=>item.ok)).toBe(true);
 expect(await command({type:'trash.stats'})).toEqual({expired:0,total:2,sizeBytes});
 await command({type:'trash.restore',mediaIds:[chosen[0].id]});expect(await command({type:'trash.stats'})).toEqual({expired:0,total:1,sizeBytes:chosen[1].sizeBytes});
 await command({type:'trash.purge',mediaIds:[chosen[1].id],destination:'permanent'});expect(await command({type:'trash.stats'})).toEqual({expired:0,total:0,sizeBytes:0});
 // Synthetic entries exercise pagination without deleting hundreds of fixture files.
 db.transaction(()=>{for(let i=0;i<205;i++){const id=`trash-stat-${i}`,file=path.join(temp,`synthetic-${i}.jpg`);db.prepare('INSERT INTO media(id,absolute_path,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,?,?,?)').run(id,file,'photo',i+1,1,id);db.prepare("INSERT INTO trash_entries(media_id,original_path,stored_path,state,snapshot_json,retention_days,expiry_action) VALUES(?,?,?,'stored','{}',NULL,'permanent')").run(id,file,file+'.trash');}})();
 db.prepare('INSERT INTO hidden_media(media_id) VALUES(?)').run('trash-stat-0');await command({type:'roots.setEnabled',id:(await command({type:'roots.list'}))[0].id,enabled:false});
 expect(await command({type:'trash.list'})).toHaveLength(200);expect(await command({type:'trash.stats'})).toEqual({expired:0,total:205,sizeBytes:205*206/2});
});
it('stores one shared label, inherits every parent, and deduplicates diamond paths in search and smart albums',async()=>{
 const a=await command({type:'tags.create',name:'人物'}),b=await command({type:'tags.create',name:'旅行'});
 const c=await command({type:'tags.create',name:'家人',parentId:a.id});const reused=await command({type:'tags.create',name:'家人',parentId:b.id});expect(reused).toMatchObject({id:c.id,reused:true});
 const d=await command({type:'tags.create',name:'孩子',parentId:c.id});await command({type:'media.addTag',id:media[0].id,tagName:'孩子'});
 const tags=await command({type:'tags.list'});expect(tags).toHaveLength(4);expect(tags.find((tag:any)=>tag.id===c.id).parentIds.sort()).toEqual([a.id,b.id].sort());expect(tagOccurrences(tags).filter(tag=>tag.id===c.id)).toHaveLength(2);
 expect((await command({type:'media.tags',id:media[0].id})).map((tag:any)=>tag.id).sort()).toEqual([a.id,b.id,c.id,d.id].sort());
 expect(await command({type:'media.search',query:'',tagNames:['人物','旅行']})).toHaveLength(1);expect((await command({type:'smart.preview',rule:{relation:'AND',tags:[a.id,b.id],notTags:[]}})).total).toBe(1);
 await command({type:'tags.edit',id:b.id,name:'旅行',parentIds:[a.id]});expect(await command({type:'tags.media',id:a.id})).toHaveLength(1);expect((await command({type:'tags.list'})).find((tag:any)=>tag.id===a.id).count).toBe(1);
 await command({type:'tags.setHidden',id:b.id,hidden:true});expect(await command({type:'media.list'})).toHaveLength(2);await command({type:'tags.setHidden',id:b.id,hidden:false});expect(await command({type:'media.list'})).toHaveLength(3);
});
it('moves and deletes only the selected reference, retaining explicit parents and other branches',async()=>{
 const a=await command({type:'tags.create',name:'甲'}),b=await command({type:'tags.create',name:'乙'}),next=await command({type:'tags.create',name:'丙'}),c=await command({type:'tags.create',name:'共享',parentIds:[a.id,b.id]});await command({type:'media.addTag',id:media[0].id,tagName:'共享'});await command({type:'media.addTag',id:media[0].id,tagName:'甲'});
 await command({type:'tags.moveReference',id:c.id,fromParentId:a.id,parentId:next.id});expect((await command({type:'tags.list'})).find((tag:any)=>tag.id===c.id).parentIds.sort()).toEqual([b.id,next.id].sort());
 await command({type:'tags.delete',id:c.id,mode:'reference',parentId:b.id});expect((await command({type:'tags.list'})).find((tag:any)=>tag.id===c.id).parentIds).toEqual([next.id]);expect((await command({type:'media.tags',id:media[0].id})).map((tag:any)=>tag.id).sort()).toEqual([a.id,next.id,c.id].sort());
 await command({type:'tags.delete',id:c.id,mode:'reference',parentId:next.id});expect((await command({type:'tags.list'})).find((tag:any)=>tag.id===c.id)).toMatchObject({parentIds:[],depth:1});expect((await command({type:'media.tags',id:media[0].id})).map((tag:any)=>tag.id).sort()).toEqual([a.id,c.id].sort());
 await expect(command({type:'tags.delete',id:c.id,mode:'reference',parentId:next.id})).rejects.toThrow('引用已不存在');
});
it('global cascade deletes only exclusive descendants and preserves shared children and their media',async()=>{
 const a=await command({type:'tags.create',name:'父甲'}),b=await command({type:'tags.create',name:'父乙'}),exclusive=await command({type:'tags.create',name:'独有',parentId:a.id}),shared=await command({type:'tags.create',name:'共享',parentIds:[a.id,b.id]});const leaf=await command({type:'tags.create',name:'共享子',parentId:shared.id});await command({type:'media.addTag',id:media[0].id,tagName:'共享子'});
 const preview=await command({type:'tags.deletePreview',id:a.id});expect(preview.exclusiveChildren.map((row:any)=>row.id)).toEqual([exclusive.id]);expect(preview.sharedChildren).toHaveLength(2);
 await command({type:'tags.delete',id:a.id,mode:'tag',deleteChildren:true});const tags=await command({type:'tags.list'});expect(tags.map((tag:any)=>tag.id).sort()).toEqual([b.id,shared.id,leaf.id].sort());expect((await command({type:'media.tags',id:media[0].id})).map((tag:any)=>tag.id).sort()).toEqual([b.id,shared.id,leaf.id].sort());
});
it('rejects cycles and over-depth shared paths atomically and keeps references across restarts',async()=>{
 const chain:any[]=[];for(let i=0;i<5;i++)chain.push(await command({type:'tags.create',name:`层${i}`,parentId:chain.at(-1)?.id}));const extra=await command({type:'tags.create',name:'共享'});
 await expect(command({type:'tags.create',name:'共享',parentId:chain[4].id})).rejects.toThrow('5 级');await expect(command({type:'tags.edit',id:chain[0].id,name:'错误改名',parentIds:[chain[2].id]})).rejects.toThrow('自己或子标签');
 await command({type:'tags.edit',id:extra.id,name:'共享',parentIds:[chain[0].id,chain[1].id]});service.close();closeDatabase(db);db=openDatabase(path.join(temp,'library.db'));service=new LibraryService(db);const tags=await command({type:'tags.list'});expect(tags.find((row:any)=>row.id===extra.id).parentIds.sort()).toEqual([chain[0].id,chain[1].id].sort());expect(tags.find((row:any)=>row.id===chain[0].id).name).toBe('层0');
});
it('migrates existing single-parent tags once and does not resurrect removed references',async()=>{
 const a=await command({type:'tags.create',name:'原父'}),b=await command({type:'tags.create',name:'原子'});db.prepare('UPDATE tags SET parent_id=? WHERE id=?').run(a.id,b.id);db.prepare('DELETE FROM schema_migrations WHERE version>=7').run();db.prepare('INSERT OR IGNORE INTO schema_migrations(version) VALUES(6)').run();service.close();closeDatabase(db);
 db=openDatabase(path.join(temp,'library.db'));service=new LibraryService(db);expect((await command({type:'tags.list'})).find((tag:any)=>tag.id===b.id).parentIds).toEqual([a.id]);expect((await readdir(temp)).some(name=>name.includes('.pre-m2-'))).toBe(true);
 await command({type:'tags.delete',id:b.id,mode:'reference',parentId:a.id});service.close();closeDatabase(db);db=openDatabase(path.join(temp,'library.db'));service=new LibraryService(db);expect((await command({type:'tags.list'})).find((tag:any)=>tag.id===b.id).parentIds).toEqual([]);
});
it('stores and searches bilingual names, initials and English without duplicate label records',async()=>{
 const tag=await command({type:'tags.create',name:'中文',englishName:'Chinese'});await command({type:'media.addTag',id:media[0].id,tagName:'Chinese'});const [row]=await command({type:'tags.list'});expect(row).toMatchObject({id:tag.id,name:'中文',englishName:'Chinese'});expect(tagLabel(row)).toBe('中文（Chinese）');
 for(const query of ['z','中','C'])expect(matchesSearch(row.name+' '+row.englishName,query)).toBe(true);
 for(const query of ['Chinese','中','z'])expect(await command({type:'media.search',query})).toHaveLength(1);expect(await command({type:'media.search',query:'',tagNames:['Chinese']})).toHaveLength(1);
 const english=await command({type:'tags.create',name:'Travel'});const englishRow=(await command({type:'tags.list'})).find((row:any)=>row.id===english.id);expect(englishRow.englishName).toBe('Travel');expect(tagLabel(englishRow)).toBe('Travel');expect(tagLabel({name:'Chinese',englishName:'chinese'})).toBe('Chinese');
 await command({type:'tags.edit',id:tag.id,name:'中文',englishName:'Mandarin'});expect(await command({type:'media.search',query:'Mandarin'})).toHaveLength(1);expect(await command({type:'media.search',query:'Chinese'})).toHaveLength(0);
});
it('merges all parent and child references without duplicating existing edges',async()=>{
 const a=await command({type:'tags.create',name:'父A'}),b=await command({type:'tags.create',name:'父B'}),source=await command({type:'tags.create',name:'来源',parentId:a.id}),target=await command({type:'tags.create',name:'目标',parentId:b.id}),child=await command({type:'tags.create',name:'孩子',parentIds:[source.id,target.id]});await command({type:'media.addTag',id:media[0].id,tagName:'孩子'});
 const preview=await command({type:'tags.mergePreview',sourceId:source.id,targetId:target.id});await command({type:'tags.merge',sourceId:source.id,targetId:target.id,revision:preview.revision});const tags=await command({type:'tags.list'});expect(tags.find((row:any)=>row.id===source.id)).toBeUndefined();expect(tags.find((row:any)=>row.id===target.id).parentIds.sort()).toEqual([a.id,b.id].sort());expect(tags.find((row:any)=>row.id===child.id).parentIds).toEqual([target.id]);
});
it('removes nested IPC wrappers but retains the meaningful error message',()=>{expect(userErrorMessage(new Error("Error invoking remote method 'lumina:command': Error: 标签名称已存在"))).toBe('标签名称已存在');expect(userErrorMessage('Error: Error: 保存失败')).toBe('保存失败');});
it('aggregates the whole filtered time axis and jumps by indexed time boundaries with bounded result pages',async()=>{
 const times=[new Date(2026,9,12).getTime(),new Date(2025,0,12).getTime(),new Date(2020,3,12).getTime()];for(let i=0;i<3;i++)db.prepare('UPDATE media SET modified_at_ms=?,captured_at_ms=NULL WHERE id=?').run(times[i],media[i].id);
 const options={query:'',sortBy:'fileTime'};expect(await command({type:'media.timeline',...options})).toEqual([{month:'2026-10',count:1},{month:'2025-01',count:1},{month:'2020-04',count:1}]);
 expect((await command({type:'media.search',...options,sort:'desc',limit:1,timeBeforeMs:new Date(2025,1,1).getTime()})).map((row:any)=>row.id)).toEqual([media[1].id]);expect((await command({type:'media.search',...options,sort:'asc',limit:1,timeFromMs:new Date(2025,0,1).getTime()})).map((row:any)=>row.id)).toEqual([media[1].id]);
 await command({type:'media.addTag',id:media[1].id,tagName:'时间轴'});await command({type:'media.hide',id:media[2].id});expect(await command({type:'media.timeline',...options,tagNames:['时间轴']})).toEqual([{month:'2025-01',count:1}]);expect(await command({type:'media.timeline',...options,excludeUntagged:true})).toHaveLength(1);expect(await command({type:'media.timeline',...options,untaggedOnly:true})).toEqual([{month:'2026-10',count:1}]);
 db.prepare('UPDATE media SET captured_at_ms=? WHERE id=?').run(new Date(2019,1,1).getTime(),media[0].id);expect((await command({type:'media.timeline',query:'',sortBy:'capturedAt'})).map((row:any)=>row.month)).toEqual(['2025-01','2019-02']);expect((await command({type:'media.filteredStats'})).total).toBe(2);
});
it('restores smart album exclusions singly or together while retaining hidden and rule restrictions',async()=>{
 const tag=await command({type:'tags.create',name:'相册规则'});for(const item of media)await command({type:'media.addTag',id:item.id,tagName:'相册规则'});const rule={relation:'AND',tags:[tag.id],notTags:[],excludedMediaIds:[]};const preview=await command({type:'smart.preview',rule}),album=await command({type:'smart.save',name:'找回测试',rule,revision:preview.revision});
 await command({type:'smart.exclude',id:album.id,mediaIds:media.map(item=>item.id)});expect(await command({type:'albums.media',id:album.id})).toHaveLength(0);const excluded=await command({type:'smart.excluded',id:album.id,limit:2});expect(excluded.total).toBe(3);expect(excluded.items).toHaveLength(2);
 expect(await command({type:'smart.restoreExcluded',id:album.id,mediaIds:[media[0].id]})).toEqual({restored:1,remaining:2});expect(await command({type:'albums.media',id:album.id})).toHaveLength(1);await command({type:'media.hide',id:media[1].id});await command({type:'media.removeTag',id:media[2].id,tagName:'相册规则'});await command({type:'smart.restoreExcluded',id:album.id,all:true});expect(await command({type:'albums.media',id:album.id})).toHaveLength(1);expect((await command({type:'smart.excluded',id:album.id})).total).toBe(0);
 const ordinary=await command({type:'albums.create',name:'普通'});await expect(command({type:'smart.excluded',id:ordinary.id})).rejects.toThrow('智能相册不存在');
});
it('previews only explicitly checked duplicate files and binds the chosen removal set to confirmation',async()=>{
 for(let i=0;i<2;i++)await copyFile(media[0].absolutePath,path.join(temp,'fixtures',`copy-${i}.jpg`));await command({type:'roots.scan',id:(await command({type:'roots.list'}))[0].id});const job=await command({type:'jobs.start',kind:'duplicates'});for(let i=0;i<200;i++){const result=await command({type:'jobs.result',id:job.id});if(result.status==='completed')break;await new Promise(resolve=>setTimeout(resolve,10));}
 const [group]=await command({type:'duplicates.list'});expect(group).toHaveLength(3);expect((await command({type:'duplicates.cleanupPreview',keepIds:[group[0].id],removeIds:[]})).mediaIds).toEqual([]);
 const selected=[group[1].id],plan=await command({type:'duplicates.cleanupPreview',keepIds:[group[0].id],removeIds:selected});expect(plan.mediaIds).toEqual(selected);expect(plan.keepCount).toBe(2);expect(plan.sizeBytes).toBe(group[1].sizeBytes);
 expect(await command({type:'duplicates.validateCleanup',keepIds:[group[0].id],removeIds:selected,revision:plan.revision})).toEqual({ok:true});await expect(command({type:'duplicates.validateCleanup',keepIds:[group[0].id],removeIds:[group[1].id,group[2].id],revision:plan.revision})).rejects.toThrow('已变化');expect(await command({type:'media.list'})).toHaveLength(5);
});
it('defaults label search to recent choices and persists the alternate name order independently of media',async()=>{
 expect(await command({type:'tags.searchPreferences'})).toEqual({order:'recent',recentIds:[]});const a=await command({type:'tags.create',name:'AParent'}),child=await command({type:'tags.create',name:'ZChild',parentId:a.id}),b=await command({type:'tags.create',name:'BRoot'});await command({type:'media.addTag',id:media[0].id,tagName:'AParent'});await command({type:'media.addTag',id:media[0].id,tagName:'BRoot'});expect((await command({type:'tags.searchPreferences'})).recentIds.slice(0,2)).toEqual([b.id,a.id]);
 await command({type:'tags.configureSearch',order:'name'});service.close();closeDatabase(db);db=openDatabase(path.join(temp,'library.db'));service=new LibraryService(db);expect((await command({type:'tags.searchPreferences'})).order).toBe('name');const tags=await command({type:'tags.list'});expect(tagOccurrences(tags.sort((a:any,b:any)=>a.name.localeCompare(b.name))).map(tag=>tag.id)).toEqual([a.id,child.id,b.id]);expect(await command({type:'media.list'})).toHaveLength(3);
});
