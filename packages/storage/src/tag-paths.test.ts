import {ensureDirectoryAlbums,addLibraryRoot,saveDirectoryConfiguration,applyDirectoryRules} from './index.js';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {openDatabase,createTag,setTagParents,addTagToMedia,removeTagFromMedia,listMediaTags,searchMedia,mediaTagAssignments,ruleMembers,ruleWhere,smartRuleJsonSql,saveOrdinaryAlbum,addMediaToAlbum,createAlbum,mediaCardTags,hiddenReasons,inheritTagAncestors,mergePreview,mergeTags,type LuminaDatabase} from './index.js';
let db:LuminaDatabase,A:string,B:string,a:string,b:string;
beforeEach(()=>{db=openDatabase(':memory:');for(const id of ['one','two','three'])db.prepare("INSERT INTO media(id,absolute_path,file_name,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,?,'photo',10,1,?)").run(id,'C:/'+id+'.jpg',id+'.jpg',id);A=createTag(db,'A');B=createTag(db,'B');a=createTag(db,'a-child');b=createTag(db,'b-child');setTagParents(db,a,[A,B]);setTagParents(db,b,[A]);});
afterEach(()=>db.close());
const ids=(options:any={})=>searchMedia(db,'',options).map(row=>row.id).sort();
const members=(rule:any)=>ruleMembers(db,{relation:'AND',tags:[],notTags:[],excludedMediaIds:[],...rule}).map(row=>row.id).sort();
it('isolates a selected occurrence in display, parent/child queries, exclusions, counts and hover cards',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);
 expect(listMediaTags(db,'one').map(row=>row.id).sort()).toEqual([A,a].sort());
 expect(ids({tagNames:['A']})).toEqual(['one']);expect(ids({tagNames:['B']})).toEqual([]);expect(ids({tagNames:['b-child']})).toEqual([]);
 expect(ids({tagFilters:[{tagId:a,pathIds:[A,a]}]})).toEqual(['one']);expect(ids({tagFilters:[{tagId:a,pathIds:[B,a]}]})).toEqual([]);
 expect(ids({excludeTagFilters:[{tagId:a,pathIds:[B,a]}]})).toContain('one');
 expect(mediaCardTags(db,['one']).one!.map(row=>row.name)).toEqual(['A > a-child']);
});
it('keeps two occurrences separate, rejects redundant parent additions, and removes only the requested branch',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'one','A',[A]);addTagToMedia(db,'one','a-child',[B,a]);
 expect(db.prepare('SELECT * FROM media_tag_paths').all()).toHaveLength(2);
 removeTagFromMedia(db,'one','a-child',[A,a]);expect(ids({tagNames:['A']})).toEqual([]);expect(ids({tagNames:['B']})).toEqual(['one']);
 addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'one','b-child',[A,b]);removeTagFromMedia(db,'one','A',[A],true);
 expect(mediaTagAssignments(db,['one']).filter(row=>!row.inherited).map(row=>row.path)).toEqual(['B > a-child']);
});
it('retains an explicit parent added before a child after the child is removed',()=>{
 addTagToMedia(db,'one','A',[A]);addTagToMedia(db,'one','a-child',[A,a]);removeTagFromMedia(db,'one','a-child',[A,a]);
 expect(ids({tagNames:['A']})).toEqual(['one']);expect(ids({tagNames:['a-child']})).toEqual([]);
 expect(mediaTagAssignments(db,['one'])).toMatchObject([{pathIds:[A],inherited:false}]);
});
it('distinguishes exact tag searches from inherited inclusion and keeps common paths separate in batch summaries',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'two','A',[A]);addTagToMedia(db,'two','a-child',[B,a]);
 expect(ids({tagFilters:[{tagId:A,pathIds:[A]}]})).toEqual(['one','two']);
 expect(ids({tagFilters:[{tagId:A,pathIds:[A],exact:true}]})).toEqual(['two']);
 const summary=mediaTagAssignments(db,['one','two']);expect(summary.find(row=>row.key===JSON.stringify([A]))?.count).toBe(2);expect(summary.find(row=>row.key===JSON.stringify([A,a]))?.count).toBe(1);expect(summary.find(row=>row.key===JSON.stringify([B,a]))?.count).toBe(1);
});
it('preserves unknown legacy paths and explicit parent provenance during recomputation',()=>{
 addTagToMedia(db,'one','a-child');addTagToMedia(db,'one','A');inheritTagAncestors(db,'one');
 expect(ids({tagNames:['B']})).toEqual(['one']);expect(mediaTagAssignments(db,['one']).filter(row=>row.legacy).map(row=>row.name).sort()).toEqual(['A','a-child']);
 removeTagFromMedia(db,'one','a-child');expect(ids({tagNames:['A']})).toEqual(['one']);expect(ids({tagNames:['B']})).toEqual([]);
});
it('uses the same AND/OR and negative path rules in smart albums and account ACL expressions',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'two','a-child',[B,a]);addTagToMedia(db,'three','a-child');
 for(const relation of ['AND','OR'] as const)for(const exact of [false,true])for(const negative of [false,true]){
  const rule={relation,tags:[a],notTags:[],excludedMediaIds:[],tagFilters:[{tagId:A,pathIds:[A],exact}],notTagFilters:negative?[{tagId:B,pathIds:[B]}]:[]};
  const sql=db.prepare(`SELECT m.id FROM media m JOIN (SELECT ? AS rule) rules WHERE ${smartRuleJsonSql('rules.rule')} ORDER BY m.id`).all(JSON.stringify(rule)) as {id:string}[];
  expect(sql.map(row=>row.id)).toEqual(members(rule));
 }
 expect(members({tagFilters:[{tagId:a,pathIds:[A,a]}]})).toEqual(['one','three']);expect(members({tags:[B]})).toEqual(['three','two']);
});
it('hides only media associated with the hidden parent branch and preserves single-item exceptions',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'two','a-child',[B,a]);
 db.prepare('INSERT INTO tag_options(tag_id,blocked) VALUES(?,1) ON CONFLICT(tag_id) DO UPDATE SET blocked=1').run(B);
 expect(ids()).toEqual(['one','three']);expect(hiddenReasons(db,['one','two']).byMedia).toEqual({two:[B]});
 db.prepare('INSERT INTO tag_visibility_exceptions VALUES(?,?)').run('two',B);expect(ids()).toEqual(['one','three','two']);
});
it('applies ordinary album tags through the chosen path, including inherited album bindings',()=>{
 const album=saveOrdinaryAlbum(db,{name:'album',description:'',tagIds:[],tagPaths:[[A,a]]});const child=createAlbum(db,'child');db.prepare('UPDATE albums SET parent_id=? WHERE id=?').run(album.id,child.id);addMediaToAlbum(db,child.id,['one']);
 expect(ids({tagNames:['A']})).toEqual(['one']);expect(ids({tagNames:['B']})).toEqual([]);
});
it('does not redirect existing assignments to another branch after a graph reference is removed',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);setTagParents(db,a,[B]);expect(ids({tagNames:['B']})).toEqual([]);expect(ids({tagNames:['A']})).toEqual([]);expect(ids({tagNames:['a-child']})).toEqual(['one']);
});
it('rejects forged, incomplete and stale paths without assigning another branch',()=>{
 for(const path of [[B,b],[a],[A,a,b],[A,B,a]])expect(()=>addTagToMedia(db,'one','a-child',path)).toThrow(/路径|层级/);
 expect(db.prepare('SELECT * FROM media_tag_paths').all()).toEqual([]);expect(ids({tagNames:['a-child']})).toEqual([]);
});
it('keeps selected paths on rename and merge without creating all-parent memberships',()=>{
 addTagToMedia(db,'one','a-child',[A,a]);const next=createTag(db,'merged');setTagParents(db,next,[B]);
 mergeTags(db,a,next,mergePreview(db,a,next).revision);
 expect(ids({tagNames:['A']})).toEqual(['one']);expect(ids({tagNames:['B']})).toEqual([]);
 expect(mediaTagAssignments(db,['one']).some(row=>row.path==='A > merged')).toBe(true);
});

it('converts a legacy all-path association only after an explicit replacement request',()=>{
 addTagToMedia(db,'one','a-child');addTagToMedia(db,'one','A');addTagToMedia(db,'one','a-child',[A,a],true);
 expect(ids({tagNames:['B']})).toEqual([]);expect(ids({tagNames:['A']})).toEqual(['one']);expect(mediaTagAssignments(db,['one']).filter(row=>row.legacy).map(row=>row.name)).toEqual(['A']);
});

it('inherits stored ordinary album paths when a directory scan discovers new media',()=>{
 const root=addLibraryRoot(db,'C:/','root');saveDirectoryConfiguration(db,root.id,{autoAlbums:true,hierarchy:false,rules:[]});ensureDirectoryAlbums(db,root.id,[]);
 const album=(db.prepare('SELECT album_id AS id FROM directory_albums WHERE root_id=?').get(root.id) as {id:string});saveOrdinaryAlbum(db,{id:album.id,name:'root-album',description:'',tagIds:[],tagPaths:[[A,a]]});
 applyDirectoryRules(db,'one','C:/one.jpg');expect(ids({tagNames:['A']})).toEqual(['one']);expect(ids({tagNames:['B']})).toEqual([]);
});

it('shows only the longest path while preserving independently added prefixes through successive removals',()=>{
 const leaf=createTag(db,'deep-leaf');setTagParents(db,leaf,[a]);
 addTagToMedia(db,'one','A',[A]);addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'one','deep-leaf',[A,a,leaf]);
 const before=db.prepare('SELECT * FROM media_tag_paths ORDER BY path_json').all();
 const summary=mediaTagAssignments(db,['one']);expect(summary.filter(row=>!row.coveredByDescendants).map(row=>row.path)).toEqual(['A > a-child > deep-leaf']);expect(summary.filter(row=>row.coveredByDescendants).map(row=>row.path)).toEqual(['A','A > a-child']);
 expect(mediaCardTags(db,['one']).one!.map(row=>row.name)).toEqual(['A > a-child > deep-leaf']);expect(db.prepare('SELECT * FROM media_tag_paths ORDER BY path_json').all()).toEqual(before);
 removeTagFromMedia(db,'one','deep-leaf',[A,a,leaf]);expect(mediaCardTags(db,['one']).one!.map(row=>row.name)).toEqual(['A > a-child']);
 removeTagFromMedia(db,'one','a-child',[A,a]);expect(mediaCardTags(db,['one']).one!.map(row=>row.name)).toEqual(['A']);
});
it('keeps sibling and shared-parent branches distinct and leaves collapsed parents available for branch deletion',()=>{
 const leaf=createTag(db,'deep-leaf');setTagParents(db,leaf,[a]);
 addTagToMedia(db,'one','deep-leaf',[A,a,leaf]);addTagToMedia(db,'one','a-child',[B,a]);addTagToMedia(db,'one','b-child',[A,b]);
 expect(mediaCardTags(db,['one']).one!.map(row=>row.name)).toEqual(['A > a-child > deep-leaf','A > b-child','B > a-child']);
 expect(mediaTagAssignments(db,['one']).find(row=>row.key===JSON.stringify([A]))).toMatchObject({coveredByDescendants:true,count:1});
 removeTagFromMedia(db,'one','A',[A],true);expect(mediaCardTags(db,['one']).one!.map(row=>row.name)).toEqual(['B > a-child']);expect(ids({tagNames:['A']})).toEqual([]);expect(ids({tagNames:['B']})).toEqual(['one']);
});
it('compacts each media independently while preserving parents needed by mixed batch selections',()=>{
 addTagToMedia(db,'one','A',[A]);addTagToMedia(db,'one','a-child',[A,a]);addTagToMedia(db,'two','A',[A]);
 const summary=mediaTagAssignments(db,['one','two']);expect(summary.find(row=>row.key===JSON.stringify([A]))).toMatchObject({count:2,coveredByDescendants:false});
 const cards=mediaCardTags(db,['one','two']);expect(cards.one!.map(row=>row.name)).toEqual(['A > a-child']);expect(cards.two!.map(row=>row.name)).toEqual(['A']);
 addTagToMedia(db,'two','b-child',[A,b]);expect(mediaTagAssignments(db,['one','two']).find(row=>row.key===JSON.stringify([A]))).toMatchObject({count:2,coveredByDescendants:true});
});
