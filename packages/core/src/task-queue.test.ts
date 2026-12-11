import {afterEach,beforeEach,expect,it} from 'vitest';
import {openDatabase,closeDatabase,type LuminaDatabase} from '@lumina/storage';
import {organizationCommandSchema} from '@lumina/contracts';
import {OrganizationJobs} from './organization-jobs.js';
import {assertTaskCapacity} from './task-capacity.js';

let db:LuminaDatabase,jobs:OrganizationJobs;
const release:Array<()=>void>=[],started:string[]=[];
async function until(check:()=>boolean){for(let i=0;i<1000;i++){if(check())return;await new Promise(resolve=>setTimeout(resolve,2));}throw Error('queue did not settle');}
function options(id:string){const parsed=organizationCommandSchema.parse({type:'jobs.start',kind:'delete',mediaIds:[id]});if(parsed.type!=='jobs.start')throw Error('invalid options');return parsed;}
beforeEach(()=>{
 db=openDatabase(':memory:');release.length=0;started.length=0;
 for(let i=0;i<4;i++)db.prepare("INSERT INTO media(id,absolute_path,kind,size_bytes,modified_at_ms,fingerprint) VALUES(?,?,'photo',1,1,?)").run('m'+i,'C:/queue-fixtures/'+i+'.jpg','fp'+i);
 jobs=new OrganizationJobs(db,()=>{},async id=>{started.push(id);await new Promise<void>(resolve=>release.push(resolve));});
});
afterEach(async()=>{for(const row of db.prepare("SELECT id FROM tasks WHERE status IN('running','queued','paused') AND kind IN('delete','visibility')").all() as {id:string}[])jobs.control(row.id,'cancel');for(const resolve of release.splice(0))resolve();await until(()=>!(db.prepare('SELECT id FROM tasks').all() as {id:string}[]).some(row=>jobs.isActive(row.id)));closeDatabase(db);});

it('accepts three consecutive submissions, runs FIFO without overlap and rejects a fourth before insertion',async()=>{
 const first=jobs.start(options('m0')),second=jobs.start(options('m1')),third=jobs.start(options('m2'));
 expect(()=>jobs.start(options('m3'))).toThrow('后台任务队列已满');expect(db.prepare('SELECT COUNT(*) AS n FROM tasks').get()).toEqual({n:3});
 await until(()=>started.length===1);expect(started).toEqual(['m0']);expect(jobs.result(second.id).status).toBe('queued');
 release.shift()!();await until(()=>started.length===2);expect(started).toEqual(['m0','m1']);expect(jobs.result(first.id).status).toBe('completed');
 release.shift()!();await until(()=>started.length===3);expect(started).toEqual(['m0','m1','m2']);release.shift()!();await until(()=>!jobs.isActive(third.id));
 expect(jobs.result(third.id).status).toBe('completed');
});

it('cancels a waiting task without touching its files and frees a slot immediately',async()=>{
 jobs.start(options('m0'));const waiting=jobs.start(options('m1'));jobs.start(options('m2'));
 await until(()=>started.length===1);jobs.control(waiting.id,'cancel');const next=jobs.start(options('m3'));expect(jobs.result(waiting.id).status).toBe('cancelled');
 release.shift()!();await until(()=>started.length===2);expect(started).toEqual(['m0','m2']);release.shift()!();await until(()=>started.length===3);expect(started).toEqual(['m0','m2','m3']);release.shift()!();await until(()=>!jobs.isActive(next.id));
});

it('releases capacity for paused manual tasks while excluding automatic maintenance',()=>{
 db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES('thumb','thumbnail','running','{}')").run();
 db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES('sync','visibility','queued',?)").run(JSON.stringify({options:{syncOnly:true}}));
 for(let i=0;i<3;i++)db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES(?,'import','paused','{}')").run('import-'+i);
 expect(jobs.activeCount()).toBe(0);expect(()=>assertTaskCapacity(db)).not.toThrow();
 const next=jobs.start(options('m0'));expect(jobs.result(next.id).status).toBe('queued');expect(jobs.activeCount()).toBe(1);
 // Synthetic maintenance rows are not OrganizationJobs controls.
 db.prepare("DELETE FROM tasks WHERE id IN('thumb','sync','import-0','import-1','import-2')").run();
});
it('checks capacity again when resuming and preserves paused progress if all three slots are occupied',async()=>{
 const paused=jobs.start(options('m0'));jobs.control(paused.id,'pause');
 for(let i=0;i<3;i++)db.prepare("INSERT INTO tasks(id,kind,status,payload_json) VALUES(?,'tags','queued','{}')").run('occupied-'+i);
 expect(()=>jobs.control(paused.id,'resume')).toThrow('后台任务队列已满');expect(jobs.result(paused.id)).toMatchObject({status:'paused',processed:0,counts:{pending:1}});
 db.prepare("UPDATE tasks SET status='paused' WHERE id='occupied-0'").run();jobs.control(paused.id,'resume');expect(jobs.activeCount()).toBe(3);
 await until(()=>started.length===1);release.shift()!();await until(()=>!jobs.isActive(paused.id));expect(jobs.result(paused.id).status).toBe('completed');
});
