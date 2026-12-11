import {it,expect} from 'vitest';
import {queueRecovery} from './recovery-command';
it('serializes concurrent recovery reads and writes, skips stale reads and continues after failure',async()=>{
 let release!:()=>void,active=0;const gate=new Promise<void>(resolve=>release=resolve),calls:string[]=[];
 const first=queueRecovery(async()=>{active++;await gate;active--;calls.push('read');});
 const stale=queueRecovery(async()=>{calls.push('stale');},()=>false);
 const failed=queueRecovery(async()=>{expect(active).toBe(0);calls.push('failed');throw Error('expected');});
 const handled=expect(failed).rejects.toThrow('expected');
 const write=queueRecovery(async()=>{expect(active).toBe(0);calls.push('write');return true;});
 release();await first;await stale;await handled;expect(await write).toBe(true);expect(calls).toEqual(['read','failed','write']);
});
