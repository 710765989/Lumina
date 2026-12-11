export type ConnectionTiming={kind:string;totalMs:number;serverMs:number|null;bytes:number};
const recent=new Map<string,ConnectionTiming>();
export function connectionTimings(){return [...recent.values()];}
export function recordConnection(url:string,response:Response,started:number,bytes?:number){
 const path=url.split('?')[0]!,kind=path==='/api/media'?'媒体列表':path==='/api/albums'?'相册列表':path==='/api/tags'?'标签列表':path.endsWith('/preview-full')?'完整分辨率':path.endsWith('/preview')?'照片预览':path.endsWith('/thumbnail')?'缩略图':null;if(!kind)return;
 const match=/app;dur=([\d.]+)/u.exec(response.headers.get('Server-Timing')??''),value={kind,totalMs:Math.round(performance.now()-started),serverMs:match?Math.round(Number(match[1])):null,bytes:response.status===304?0:(bytes??Number(response.headers.get('Content-Length')))||0};
 recent.delete(kind);recent.set(kind,value);if(typeof window!=='undefined')window.dispatchEvent(new Event('lumina-mobile-connection-timing'));
}
