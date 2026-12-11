import {expect,it,vi} from 'vitest';
import {metadataRefresh} from '../apps/desktop/renderer/src/metadata-refresh';

function deferred<T>(){let resolve!:(value:T)=>void,reject!:(error:unknown)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}

it('discards an old album snapshot and coalesces removals into one trailing read',async()=>{
 const old=deferred<string[]>(),current=deferred<string[]>(),apply=vi.fn(),failed=vi.fn();
 const read=vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise),refresh=metadataRefresh(read,apply,failed);
 const first=refresh();await Promise.resolve();expect(read).toHaveBeenCalledTimes(1);
 expect(refresh()).toBe(first);refresh();refresh();old.resolve(['removed-cover']);await Promise.resolve();await Promise.resolve();
 expect(apply).not.toHaveBeenCalled();expect(read).toHaveBeenCalledTimes(2);
 current.resolve([]);await first;expect(apply.mock.calls).toEqual([[[]]]);expect(failed).not.toHaveBeenCalled();
});

it('retries after an obsolete failure and permits later independent refreshes',async()=>{
 const old=deferred<string[]>(),apply=vi.fn(),failed=vi.fn(),read=vi.fn().mockReturnValueOnce(old.promise).mockResolvedValue([]);
 const refresh=metadataRefresh(read,apply,failed),work=refresh();await Promise.resolve();refresh();old.reject(Error('obsolete'));await work;
 expect(failed).not.toHaveBeenCalled();expect(apply.mock.calls).toEqual([[[]]]);
 await refresh();expect(read).toHaveBeenCalledTimes(3);expect(apply).toHaveBeenCalledTimes(2);
});

it('reports the current failure and releases the queue for retry',async()=>{
 const error=Error('offline'),apply=vi.fn(),failed=vi.fn(),read=vi.fn().mockRejectedValueOnce(error).mockResolvedValue([]),refresh=metadataRefresh(read,apply,failed);
 await refresh();expect(failed.mock.calls).toEqual([[error]]);expect(apply).not.toHaveBeenCalled();
 await refresh();expect(apply.mock.calls).toEqual([[[]]]);
});
