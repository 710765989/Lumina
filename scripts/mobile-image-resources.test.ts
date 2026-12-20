import {expect,it,vi} from 'vitest';
import {ImageResources} from '../apps/desktop/mobile/image-resources';
function acquire(pool:ImageResources,key:string,reuseThumbnail=false){let release=()=>{};const ready=new Promise<string>((resolve,reject)=>{release=pool.acquire(key,{ready:resolve,error:()=>reject(Error('Image unavailable'))},reuseThumbnail);});return {ready,release:()=>release()};}
it('coalesces shared images and revalidates idle bytes without retransmission or a second object URL',async()=>{
 const fetcher=vi.fn(async()=>new Response('encoded-image',{headers:{ETag:'"v1"'}})),pool=new ImageResources(undefined,undefined,fetcher as typeof fetch);
 try{const all=Array.from({length:20},()=>acquire(pool,'/api/media/a/preview'));const urls=await Promise.all(all.map(value=>value.ready));expect(new Set(urls).size).toBe(1);expect(fetcher).toHaveBeenCalledTimes(1);all.forEach(value=>value.release());
  fetcher.mockImplementation(async()=>new Response(null,{status:304,headers:{ETag:'"v1"'}}));const again=acquire(pool,'/api/media/a/preview');expect(await again.ready).toBe(urls[0]);expect(fetcher).toHaveBeenCalledTimes(2);expect((fetcher.mock.calls[1] as any)[1].headers).toEqual({'If-None-Match':'"v1"'});again.release();
 }finally{pool.clear();}
});
it('does not reuse cached pixels after authorization is denied and clears them on session changes',async()=>{
 const expired=vi.fn(),fetcher=vi.fn(async()=>new Response('private-image',{headers:{ETag:'"v1"'}})),pool=new ImageResources(undefined,undefined,fetcher as typeof fetch,expired);
 try{const first=acquire(pool,'/api/media/a/preview');await first.ready;first.release();fetcher.mockImplementation(async()=>new Response(null,{status:401}));const denied=acquire(pool,'/api/media/a/preview');await expect(denied.ready).rejects.toThrow();denied.release();expect(expired).toHaveBeenCalledTimes(1);
  pool.clear();fetcher.mockImplementation(async()=>new Response('new-account-image',{headers:{ETag:'"v2"'}}));const next=acquire(pool,'/api/media/a/preview');await next.ready;expect((fetcher.mock.calls.at(-1) as any)[1].headers).toEqual({});next.release();
 }finally{pool.clear();}
});
it('evicts inactive encoded images at the byte limit while retaining a displayed image',async()=>{
 const revoke=vi.spyOn(URL,'revokeObjectURL'),fetcher=vi.fn(async()=>new Response('12345678',{headers:{ETag:'"v1"'}})),pool=new ImageResources(12,10,fetcher as typeof fetch);
 try{const visible=acquire(pool,'/api/media/visible/thumbnail'),url=await visible.ready,other=acquire(pool,'/api/media/other/thumbnail'),otherUrl=await other.ready;other.release();expect(revoke.mock.calls.some(([value])=>value===otherUrl)).toBe(true);expect(revoke.mock.calls.some(([value])=>value===url)).toBe(false);visible.release();
 }finally{pool.clear();revoke.mockRestore();}
});
it('restarts an aborted request when the same photo is immediately reopened',async()=>{
 let began!:()=>void;const started=new Promise<void>(resolve=>began=resolve);let calls=0;
 const fetcher=vi.fn(async(_url:unknown,options:any)=>{if(++calls===1){began();return new Promise<Response>((_resolve,reject)=>{options.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});});}return new Response('image',{headers:{ETag:'"v1"'}});});
 const pool=new ImageResources(undefined,undefined,fetcher as typeof fetch);
 try{const first=acquire(pool,'/api/media/a/preview');await started;first.release();const next=acquire(pool,'/api/media/a/preview');expect(await next.ready).toMatch(/^blob:/);expect(fetcher).toHaveBeenCalledTimes(2);next.release();}finally{pool.clear();}
});

it('reuses already checked thumbnails on in-session navigation until the library changes',async()=>{
 const fetcher=vi.fn(async()=>new Response('encoded-image',{headers:{ETag:'"v1"'}}));
 const pool=new ImageResources(undefined,undefined,fetcher as typeof fetch);
 try{
  const first=acquire(pool,'/api/media/a/thumbnail',true),url=await first.ready;
  first.release();
  const revisited=acquire(pool,'/api/media/a/thumbnail',true);
  expect(await revisited.ready).toBe(url);
  expect(fetcher).toHaveBeenCalledTimes(1);
  revisited.release();
  pool.invalidateThumbnails();
  fetcher.mockImplementation(async()=>new Response(null,{status:304}));
  const updated=acquire(pool,'/api/media/a/thumbnail',true);
  expect(await updated.ready).toBe(url);
  expect(fetcher).toHaveBeenCalledTimes(2);
  updated.release();
 }finally{pool.clear();}
});
