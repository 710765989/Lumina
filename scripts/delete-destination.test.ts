import {it,expect,vi,afterEach} from 'vitest';
import {lastDestination,rememberDestination} from '../apps/desktop/renderer/src/delete-destination';
afterEach(()=>vi.unstubAllGlobals());
it('isolates remembered destinations per local account and discards invalid entries',()=>{
 const map=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(key:string)=>map.get(key),setItem:(key:string,value:string)=>map.set(key,value)});
 expect(lastDestination()).toBeUndefined();
 rememberDestination('a','permanent');rememberDestination('b','system');rememberDestination(undefined,'index');
 expect(lastDestination('a')).toBe('permanent');expect(lastDestination('b')).toBe('system');expect(lastDestination()).toBe('index');
 rememberDestination('b','unknown');expect(lastDestination('b')).toBe('system');
 rememberDestination('a','software');expect(lastDestination('a')).toBe('software');
});
it('tolerates storage being unavailable',()=>{
 vi.stubGlobal('localStorage',null);rememberDestination(undefined,'system');expect(lastDestination()).toBeUndefined();
});
