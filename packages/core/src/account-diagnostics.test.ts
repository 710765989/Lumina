import {it,expect} from 'vitest';
import {traceUser4,diagnosticStep,diagnosticAsync} from './account-diagnostics.js';
import {user4DiagnosticEventSchema,type User4DiagnosticEvent} from '@lumina/contracts';
it('captures authenticated user4 stages without command arguments, private results or raw errors',async()=>{
 const rows:User4DiagnosticEvent[]=[];
 const value=await traceUser4('user4','albums.list',event=>rows.push(event),async()=>{diagnosticStep('authorize',()=>true);await diagnosticAsync('scoped-read',async()=>[{id:'secret-id',name:'private album'}]);return [{coverMode:'auto',cover:{absolutePath:'C:/private/photo.jpg'},name:'private album'}];});
 expect(value[0]?.name).toBe('private album');expect(rows.at(-1)).toMatchObject({account:'user4',command:'albums.list',state:'done',count:1,covers:1});for(const row of rows)expect(user4DiagnosticEventSchema.safeParse(row).success).toBe(true);expect(JSON.stringify(rows)).not.toMatch(/secret-id|private|absolutePath|sink/);
 await expect(traceUser4('user4','media.thumbnail',event=>rows.push(event),async()=>{throw Error('ENOENT C:/private/photo.jpg');})).rejects.toThrow('ENOENT');expect(rows.at(-1)?.error).toBe('file-missing');expect(JSON.stringify(rows)).not.toContain('photo.jpg');
});
it('never records other accounts, unsupported commands or a nested account change',async()=>{
 const rows:User4DiagnosticEvent[]=[];
 await traceUser4('other-member','albums.list',event=>rows.push(event),async()=>diagnosticStep('authorize',()=>true));await traceUser4(undefined,'media.thumbnail',event=>rows.push(event),async()=>true);await traceUser4('user4','security.login',event=>rows.push(event),async()=>true);expect(rows).toEqual([]);
 await traceUser4('user4','albums.list',event=>rows.push(event),async()=>{await traceUser4('another-member','tags.list',event=>rows.push(event),async()=>diagnosticStep('visible-media',()=>true));});expect(rows.map(row=>row.phase)).toEqual(['command','command']);
});
it('keeps overlapping user4 requests separate and does not let a failing sink change results',async()=>{
 const rows:User4DiagnosticEvent[]=[];
 await Promise.all(['albums.list','media.thumbnail'].map(command=>traceUser4('user4',command,event=>rows.push(event),async()=>{await new Promise(resolve=>setImmediate(resolve));return diagnosticStep('authorize',()=>true);})));expect(new Set(rows.map(row=>row.trace)).size).toBe(2);for(const id of new Set(rows.map(row=>row.trace)))expect(new Set(rows.filter(row=>row.trace===id).map(row=>row.command)).size).toBe(1);
 expect(await traceUser4('user4','health',()=>{throw Error('disk unavailable');},async()=>42)).toBe(42);
});
