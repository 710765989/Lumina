import {expect,it,vi} from 'vitest';
import {trashRequest} from '../apps/desktop/mobile/mobile-trash';

const signal=()=>new AbortController().signal;
const sleep=async()=>{};
it('uses one request ID on lost replies, then only polls the accepted job',async()=>{
 const api=vi.fn().mockRejectedValueOnce(new TypeError('offline'))
  .mockRejectedValueOnce({status:408}).mockRejectedValueOnce({status:429})
  .mockResolvedValueOnce({id:'job'}).mockRejectedValueOnce({status:503})
  .mockResolvedValueOnce({status:'queued'}).mockResolvedValueOnce({status:'running'})
  .mockResolvedValueOnce({status:'failed',completed:['one']});
 const result=await trashRequest(api,['one','two'],signal(),sleep);
 const calls=api.mock.calls.map(([,options])=>JSON.parse(options.body));
 expect(calls[0].requestId).toMatch(/^[a-f0-9-]{36}$/);
 expect(calls.slice(0,4)).toEqual(Array(4).fill(calls[0]));
 expect(calls.slice(4)).toEqual(Array(4).fill({type:'batch.status',id:'job'}));
 expect(result).toEqual({status:'failed',completed:['one']});
});
it.each([[400,1],[401,1],[403,1],[409,1],[429,4],[500,4]])('limits retries after HTTP %i',async(status,times)=>{
 const api=vi.fn().mockRejectedValue({status});
 await expect(trashRequest(api,['one'],signal(),sleep)).rejects.toMatchObject({status});
 expect(api).toHaveBeenCalledTimes(times);
});
it('does not resubmit after logout during backoff',async()=>{
 const session=new AbortController(),api=vi.fn().mockRejectedValue(new TypeError('offline'));
 await expect(trashRequest(api,['one'],session.signal,async()=>session.abort())).rejects.toMatchObject({name:'AbortError'});
 expect(api).toHaveBeenCalledTimes(1);
});
