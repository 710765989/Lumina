import {launchExternalPlayer} from './external-player.js';
import {coreHostError,startupErrorMessage} from './core-host-error.js';
import {WindowTray} from './window-tray.js';
import {User4Diagnostics} from './user4-diagnostics.js';
import type {LibraryChange} from '@lumina/contracts';
import {nativeText,saveNativeLanguage,nativeLanguage} from './ui-language.js';
import {LoginRecords} from './login-records.js';
import {ThumbnailMemory} from './thumbnail-memory.js';
const thumbnailMemory=new ThumbnailMemory();
import {PreviewRequests} from './preview-requests.js';
const previewRequests=new PreviewRequests();
import { app, BrowserWindow, dialog, ipcMain, protocol, shell, nativeImage, screen, powerMonitor,clipboard,safeStorage } from 'electron';
import { copyWindowsFiles,readWindowsFileList } from './windows-clipboard.js';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, stat, writeFile, unlink } from 'node:fs/promises';
import { appendFileSync, mkdirSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import {restoreWindowState,saveWindowState,windowMinimum} from './window-state.js';
import {createExternalDragController,parseExternalDrag} from './external-drag.js';
import {createMediaDragIcon} from './drag-icon.js';
import {createStartupWindow,type StartupStatus} from './startup-window.js';

// Explicit automation override allows testing the actual packaged EXE without
// opening or migrating a user's existing library. Normal launches never set it.
if(process.env.LUMINA_TEST_USER_DATA){
  if(!path.isAbsolute(process.env.LUMINA_TEST_USER_DATA))throw new Error('测试数据目录必须是绝对路径');
  app.setPath('userData',process.env.LUMINA_TEST_USER_DATA);
}
if(!app.requestSingleInstanceLock())app.exit(0);
app.on('second-instance',()=>{const window=startupScreen?.window??mainWindow;if(window&&!window.isDestroyed()){if(window===mainWindow&&windowTray)windowTray.restore();else{if(window.isMinimized())window.restore();window.show();window.focus();}}});

protocol.registerSchemesAsPrivileged([{ scheme: 'lumina-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

type Pending = { resolve: (value: unknown) => void; reject: (reason: Error) => void };
let core: ChildProcessWithoutNullStreams | undefined;
let user4Active=false,user4Diagnostics:User4Diagnostics|undefined;
let securityGeneration=0,mediaGeneration=0;const vaultStreams=new Map<AbortController,string>();const mediaStreams=new Set<ReturnType<typeof createReadStream>>();
const pending = new Map<string, Pending>();
const mainDirectory = path.dirname(fileURLToPath(import.meta.url));
let mainWindow:BrowserWindow|undefined;
let windowTray:WindowTray|undefined,pendingHiddenLibraryChange=false;
let startupScreen:ReturnType<typeof createStartupWindow>|undefined;
function writeLog(message: string): void {
  try { appendFileSync(path.join(app.getPath('userData'), 'lumina-main.log'), `${new Date().toISOString()} ${message}\n`); } catch { /* diagnostics must not stop the app */ }
}

function startCoreHost(): void {
  if (core) return;
  const workspace = path.resolve(app.getAppPath(), '..', '..');
  const packaged = app.isPackaged;
  const command = packaged ? process.execPath : (process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm');
  const args = packaged ? [path.join(app.getAppPath(), 'dist', 'core-host.cjs'), '--stdio'] : ['--filter', '@lumina/core-host', 'start:stdio'];
  writeLog(`start core packaged=${packaged} command=${command} args=${JSON.stringify(args)}`);
  const child = spawn(command, args, {
    cwd: packaged ? path.dirname(process.execPath) : workspace,
    env: { ...process.env,LUMINA_KDF_WORKER:path.join(app.getAppPath().replace(/app\.asar$/u,'app.asar.unpacked'),'dist','secure-kdf-worker.cjs'),LUMINA_JAPANESE_WORKER:path.join(app.getAppPath().replace(/app\.asar$/u,'app.asar.unpacked'),'dist','japanese-worker.cjs'),LUMINA_MOBILE_ASSET_ROOT:path.join(mainDirectory,'mobile'),LUMINA_DEFAULT_CACHE_DIR:process.env.LUMINA_TEST_USER_DATA?path.join(process.env.LUMINA_TEST_USER_DATA,'media-cache'):path.join(packaged?path.dirname(process.execPath):app.getAppPath(),'cache','media'),LUMINA_DEFAULT_VAULT_DIR:process.env.LUMINA_TEST_USER_DATA?path.join(process.env.LUMINA_TEST_USER_DATA,'vault'):path.join(packaged?path.dirname(process.execPath):app.getAppPath(),'vault'),LUMINA_IMPORT_INBOX:path.join(app.getPath('userData'),'import-inbox'), ...(packaged ? { ELECTRON_RUN_AS_NODE: '1', LUMINA_FFMPEG_PATH: path.join(app.getAppPath().replace(/app\.asar$/u, 'app.asar.unpacked'), 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg') } : {}), LUMINA_DB_PATH: path.join(app.getPath('userData'), 'data', 'lumina.db') },
    windowsHide: true,
  });
  core=child;let stderrTail='';
  const fail=(error:Error)=>{if(core!==child)return;for(const item of pending.values())item.reject(error);pending.clear();core=undefined;};
  child.stderr.on('data',chunk=>{stderrTail=(stderrTail+String(chunk)).slice(-8192);writeLog(`core stderr: ${String(chunk).trim()}`);});
  child.on('error',error=>{writeLog(`core error: ${error.message}`);fail(new Error(startupErrorMessage(error)));});
  child.stdin.on('error',error=>{writeLog(`core stdin error: ${error.message}`);fail(new Error(coreHostError(stderrTail)));});
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on('line', (line) => {
    if(core!==child)return;
    let response: { requestId?: string; ok: boolean; data?: unknown; error?: string; event?: string; change?:LibraryChange; vaultChange?:import('@lumina/contracts').VaultChange; hostRequestId?: string; path?: string };
    try { response = JSON.parse(line) as { requestId?: string; ok: boolean; data?: unknown; error?: string }; }
    catch (error) { writeLog(`core response parse failed: ${error instanceof Error ? error.message : String(error)}`); return; }
    if(response.event==='database-migration'){startupScreen?.update({phase:'data',message:(response as {message?:string}).message});return;}
    if(response.event==='user4-diagnostic'){user4Diagnostics?.accept((response as any).item);return;}
    if(response.event==='security-changed'){user4Active=false;securityGeneration++;mediaGeneration++;for(const controller of vaultStreams.keys())controller.abort();vaultStreams.clear();for(const stream of mediaStreams)stream.destroy();mediaStreams.clear();thumbnailMemory.clear();previewRequests.clear();for(const window of BrowserWindow.getAllWindows()){void window.webContents.session.clearCache();window.webContents.send('lumina:security-changed');}return;}
    if(response.event==='vault-content-changed'&&response.vaultChange){const change=response.vaultChange;for(const [controller,id] of vaultStreams)if(change.itemIds.includes(id)){controller.abort();vaultStreams.delete(controller);}if(change.mediaIds.length){mediaGeneration++;for(const stream of mediaStreams)stream.destroy();mediaStreams.clear();thumbnailMemory.clear();previewRequests.clear();}for(const window of BrowserWindow.getAllWindows()){if(change.mediaIds.length)void window.webContents.session.clearCache();window.webContents.send('lumina:vault-content-changed',change);}return;}
    if (response.event === 'library-changed') { for (const window of BrowserWindow.getAllWindows()){if(window===mainWindow&&(!window.isVisible()||window.isMinimized()))pendingHiddenLibraryChange=true;else window.webContents.send('lumina:library-changed',response.change);} return; }
    if (response.event === 'system-trash' && response.hostRequestId && response.path) {
      const requestId = response.hostRequestId;
      void shell.trashItem(response.path).then(() => core?.stdin.write(`${JSON.stringify({ hostResponseId: requestId, ok: true })}\n`))
        .catch((error) => core?.stdin.write(`${JSON.stringify({ hostResponseId: requestId, ok: false, error: String(error) })}\n`)); return;
    }
    if (!response.requestId) { writeLog('core response missing requestId'); return; }
    const item = pending.get(response.requestId);
    if (!item) return;
    pending.delete(response.requestId);
    if (response.ok) item.resolve(response.data);
    else {writeLog(`core command failed: ${response.error??'Unknown error'}`);item.reject(new Error(response.error ?? 'Core command failed'));}
  });
  child.on('exit', (code, signal) => {
    writeLog(`core exit code=${code} signal=${signal ?? ''}`);
    fail(new Error(coreHostError(stderrTail)));
  });
}

function sendCommand(command: unknown): Promise<unknown> {
  const type=(command as any)?.type,generation=securityGeneration;
  const work=()=>{startCoreHost();const requestId=randomUUID();return new Promise<unknown>((resolve,reject)=>{pending.set(requestId,{resolve,reject});core!.stdin.write(`${JSON.stringify({requestId,command})}\n`);});};
  const result=user4Diagnostics?user4Diagnostics.measure(user4Active,type,work):work();
  return result.then(value=>{
   if(type==='security.logout')user4Active=false;
   if(['security.login','security.setup','security.enable'].includes(type)||type==='security.status'&&generation===securityGeneration)user4Active=(value as any)?.enabled===true&&(value as any)?.user?.username==='user4';
   return value;
  });
}

function mediaContentType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  return ({
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.heic': 'image/heic', '.heif':'image/heif', '.avif':'image/avif',
    '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.avi': 'video/x-msvideo', '.mkv': 'video/x-matroska',
  } as Record<string, string>)[extension] ?? 'application/octet-stream';
}

async function mediaFileResponse(filePath: string, rangeHeader: string | null, type?:string,generation=mediaGeneration,slice?:{offset:number;length:number}): Promise<Response> {
  if(generation!==mediaGeneration)throw new Error('账号已变化');
  const actual = await stat(filePath),base=slice?.offset??0,file={size:slice?.length??actual.size};if(base<0||file.size<0||base+file.size>actual.size)throw new Error('实况片段已变化');if(generation!==mediaGeneration)throw new Error('账号已变化');
  const stream=(options?:{start:number;end:number})=>{const value=createReadStream(filePath,options?{start:base+options.start,end:base+options.end}:slice?{start:base,end:base+file.size-1}:undefined);mediaStreams.add(value);value.once('close',()=>mediaStreams.delete(value));return value;};
  const contentType = type??mediaContentType(filePath);
  const commonHeaders = { 'content-type': contentType, 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
  if (!rangeHeader) {
    return new Response(Readable.toWeb(stream()) as ReadableStream, {
      headers: { ...commonHeaders, 'content-length': String(file.size) },
    });
  }
  const match = /^bytes=(\d*)-(\d*)$/u.exec(rangeHeader.trim());
  if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${file.size}` } });
  let start: number;
  let end: number;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${file.size}` } });
    start = Math.max(0, file.size - suffixLength);
    end = file.size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : file.size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= file.size || end < start) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${file.size}` } });
  }
  end = Math.min(end, file.size - 1);
  const length = end - start + 1;
  return new Response(Readable.toWeb(stream({start,end})) as ReadableStream, {
    status: 206,
    headers: { ...commonHeaders, 'content-length': String(length), 'content-range': `bytes ${start}-${end}/${file.size}` },
  });
}

async function vaultResponse(id:string,kind:'original'|'thumbnail',range:string|null,generation:number){
 const abort=new AbortController();vaultStreams.set(abort,id);let first=Buffer.alloc(0);
 const cleanup=()=>{vaultStreams.delete(abort);first.fill(0);};abort.signal.addEventListener('abort',()=>first.fill(0),{once:true});
 try{
  const initial=await sendCommand({type:'vault.read',id,kind,offset:0,length:1048576}) as {data:string;size:number;name:string};
  first=Buffer.from(initial.data,'base64');initial.data='';if(abort.signal.aborted||generation!==securityGeneration)throw new Error('保险库预览已结束');
  const size=initial.size;let start=0,end=size-1;
  if(range){const match=/^bytes=(\d*)-(\d*)$/u.exec(range.trim());if(!match||!match[1]&&!match[2]){cleanup();return new Response(null,{status:416});}if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0){cleanup();return new Response(null,{status:416});}start=Math.max(0,size-suffix);}else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start){cleanup();return new Response(null,{status:416,headers:{'content-range':`bytes */${size}`}});}}
  let offset=start;
  const stream=new ReadableStream<Uint8Array>({async pull(controller){try{if(abort.signal.aborted||generation!==securityGeneration)throw new Error('保险库预览已结束');if(offset>end){controller.close();cleanup();return;}let data:Buffer;if(offset<first.length)data=Buffer.from(first.subarray(offset,Math.min(first.length,end+1)));else{const chunk=await sendCommand({type:'vault.read',id,kind,offset,length:Math.min(1048576,end-offset+1)}) as {data:string};data=Buffer.from(chunk.data,'base64');}if(abort.signal.aborted||generation!==securityGeneration){data.fill(0);throw new Error('保险库预览已结束');}if(!data.length)throw new Error('加密文件读取不完整');offset+=data.length;controller.enqueue(data);}catch(error){cleanup();controller.error(error);}},cancel(){abort.abort();cleanup();}});
  const headers:Record<string,string>={'content-type':kind==='thumbnail'?'image/jpeg':mediaContentType(initial.name),'cache-control':'no-store','accept-ranges':'bytes','content-length':String(Math.max(0,end-start+1))};if(range)headers['content-range']=`bytes ${start}-${end}/${size}`;return new Response(stream,{status:range?206:200,headers});
 }catch(error){cleanup();throw error;}
}

function registerMediaProtocol(): void {
  protocol.handle('lumina-media', async (request) => {
    try {
      const url = new URL(request.url);const generation=url.hostname==='vault'?securityGeneration:mediaGeneration;
      const kind = url.hostname;
      const mediaId = decodeURIComponent(url.pathname.slice(1));
      if (!mediaId || !['live','thumbnail', 'original', 'preview', 'playback', 'hover','vault'].includes(kind)) return new Response('Invalid media URL', { status: 400 });
      if(kind==='vault')return await vaultResponse(mediaId,url.searchParams.get('kind')==='thumbnail'?'thumbnail':'original',request.headers.get('range'),generation);
      if(kind==='live'){const result=await sendCommand({type:'media.livePhoto',id:mediaId}) as {absolutePath:string;offset:number;length:number}|null;if(!result)throw new Error('没有可播放的实况片段');return mediaFileResponse(result.absolutePath,request.headers.get('range'),'video/mp4',generation,result);}
      if (kind === 'hover') {
        const result=await sendCommand({type:'media.hoverPreview',id:mediaId,session:url.searchParams.get('session')}) as {cachePath:string};
        return mediaFileResponse(result.cachePath,request.headers.get('range'),undefined,generation);
      }
      if (kind === 'playback') {
        const result = await sendCommand({ type: 'media.compatibilityPath', id: mediaId,session:url.searchParams.get('session')??undefined }) as { cachePath: string };
        return mediaFileResponse(result.cachePath,request.headers.get('range'),undefined,generation);
      }
      if (kind === 'preview') {
        const fullSize=url.searchParams.get('full')==='1',retry=url.searchParams.get('retry'),token=Number(retry)>0?`${url.searchParams.get('session')??''}:${retry}`:undefined;
        const result=await previewRequests.load(`${mediaId}/${fullSize}`,token,regenerate=>sendCommand({type:'media.previewPath',id:mediaId,fullSize,regenerate}) as Promise<{cachePath:string}>);
        return mediaFileResponse(result.cachePath,request.headers.get('range'),undefined,generation);
      }
      if (kind === 'thumbnail') {
        const read=async()=>{
         const cachedOnly=url.searchParams.get('cache-only')==='1';
         const result=await sendCommand({type:'media.thumbnail',id:mediaId,width:480,height:320,...(cachedOnly?{cachedOnly}: {})}) as {cachePath:string}|null;
         if(!result)return new Response(null,{status:404});
         const bytes = await thumbnailMemory.read(result.cachePath);if(generation!==mediaGeneration)throw new Error('账号已变化');
         return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control':'no-store' } });};
        return await (user4Diagnostics?user4Diagnostics.measure(user4Active,'media.thumbnail',read,'protocol-read'):read());
      }
      const result = await sendCommand({ type: 'media.filePath', id: mediaId }) as { absolutePath: string; kind: string;contentType?:string };
      if (result.kind === 'video') return mediaFileResponse(result.absolutePath,request.headers.get('range'),undefined,generation);
      if (result.kind !== 'photo') return new Response('Unsupported media preview', { status: 415 });
      return mediaFileResponse(result.absolutePath,request.headers.get('range'),result.contentType,generation);
    } catch (error) {
      writeLog(`media protocol failed: ${error instanceof Error ? error.message : String(error)}`);
      return new Response('Media not available', { status: 404 });
    }
  });
}

const viewerWindows=new Set<number>();
const displayOrigins=new Map<number,{bounds:Electron.Rectangle;maximized:boolean}>();
function createWindow(): void {
  let loaded=false,prepared=false,shown=false,loadFailed=false;
  const showMain=()=>{if(shown||!loaded||!prepared||window.isDestroyed())return;shown=true;if(remembered.maximized)window.maximize();window.webContents.setBackgroundThrottling(true);window.show();window.focus();startupScreen?.close();startupScreen=undefined;writeLog('startup main shown');};
  startupScreen=createStartupWindow(path.join(mainDirectory,'preload.cjs'),()=>{if(window.isDestroyed())return;if(loadFailed||window.webContents.isCrashed()){loadFailed=false;void window.webContents.reload();}else window.webContents.send('lumina:startup-retry');},()=>app.quit());
  const stateFile=path.join(app.getPath('userData'),'window-state.json');
  const displays=screen.getAllDisplays(),primary=screen.getPrimaryDisplay();
  let remembered=restoreWindowState(stateFile,[primary,...displays.filter(display=>display.id!==primary.id)].map(display=>display.workArea));
  const minimum=windowMinimum(screen.getDisplayMatching(remembered.bounds).workArea);
  const window = new BrowserWindow({
    ...remembered.bounds,show:false,minWidth:minimum.width,minHeight:minimum.height,backgroundColor: '#f6f8fc',
    icon: path.join(mainDirectory, 'renderer', 'lumina-album-icon-256.png'),
    title: '光匣 Lumina', titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#ffffff', symbolColor: '#5d6c7b', height: 48 },
    webPreferences: { preload: path.join(mainDirectory, 'preload.cjs'), contextIsolation: true, nodeIntegration: false,backgroundThrottling:false },
  });
  mainWindow=window;
  windowTray??=new WindowTray(()=>mainWindow,path.join(mainDirectory,'renderer','lumina-album-icon-256.png'),message=>{writeLog(message);if(!window.isDestroyed())window.webContents.send('lumina:window-close-request',{id:'',error:startupErrorMessage(message)});},nativeText);
  windowTray.start();
  const updateVisibility=()=>{if(window.isDestroyed()||!shown)return;const visible=window.isVisible()&&!window.isMinimized();window.webContents.send('lumina:window-visibility',visible);if(!visible){thumbnailMemory.clear();previewRequests.clear();}else if(pendingHiddenLibraryChange){pendingHiddenLibraryChange=false;window.webContents.send('lumina:library-changed');}};
  window.on('hide',updateVisibility);window.on('minimize',updateVisibility);window.on('show',updateVisibility);window.on('restore',updateVisibility);window.webContents.on('did-finish-load',updateVisibility);window.webContents.on('did-start-loading',()=>windowTray?.cancelRequest());
  const progress=(event:Electron.IpcMainEvent,value:StartupStatus)=>{if(event.sender!==window.webContents||shown||!value||!['data','thumbnails','ready','error'].includes(value.phase))return;const status={...value,message:typeof value.message==='string'?(value.phase==='error'?startupErrorMessage(value.message):value.message).slice(0,200):undefined};writeLog(`startup ${JSON.stringify(status)}`);if(status.phase==='ready'){prepared=true;showMain();}else startupScreen?.update(status);};
  ipcMain.on('lumina:startup',progress);
  window.once('ready-to-show',()=>{loaded=true;showMain();});
  // Windows may round outer bounds differently while creating a scaled window.
  // Correct the requested size against the measured result to avoid growth on restart.
  const requested={...remembered.bounds};
  for(let attempt=0;attempt<3;attempt++){
    const actual=window.getBounds(),dx=actual.width-remembered.bounds.width,dy=actual.height-remembered.bounds.height;
    if(Math.abs(dx)<=1 && Math.abs(dy)<=1)break;
    requested.width-=dx;requested.height-=dy;window.setBounds(requested);
  }
  let timer:ReturnType<typeof setTimeout>|undefined;
  const persist=()=>{if(!shown || window.isDestroyed() || window.isMinimized() || window.isFullScreen() || displayOrigins.has(window.id))return;remembered={bounds:window.getNormalBounds(),maximized:window.isMaximized()};try{saveWindowState(stateFile,remembered);}catch(error){writeLog(`window state save failed: ${String(error)}`);}};
  const queuePersist=()=>{clearTimeout(timer);timer=setTimeout(persist,300);};
  const fitDisplay=()=>{
    if(window.isDestroyed()||window.isFullScreen()||window.isMinimized())return;
    const bounds=window.getBounds(),area=screen.getDisplayMatching(bounds).workArea;
    const min=windowMinimum(area);
    window.setMinimumSize(min.width,min.height);
    if(window.isMaximized())return;
    const width=Math.min(area.width,Math.max(min.width,bounds.width));
    const height=Math.min(area.height,Math.max(min.height,bounds.height));
    window.setBounds({width,height,x:Math.max(area.x,Math.min(bounds.x,area.x+area.width-width)),y:Math.max(area.y,Math.min(bounds.y,area.y+area.height-height))});
  };
  screen.on('display-metrics-changed',fitDisplay);
  screen.on('display-removed',fitDisplay);
  window.once('closed',()=>{screen.off('display-metrics-changed',fitDisplay);screen.off('display-removed',fitDisplay);});
  window.on('resize',queuePersist);window.on('move',queuePersist);window.on('maximize',queuePersist);window.on('unmaximize',queuePersist);
  window.on('close',event=>{clearTimeout(timer);persist();windowTray?.close(event,window,shown);});
  window.on('closed',()=>{clearTimeout(timer);ipcMain.removeListener('lumina:startup',progress);mainWindow=undefined;startupScreen?.close();startupScreen=undefined;});
  window.removeMenu();
  window.on('app-command',(event,command)=>{const action=command==='browser-backward'?'back':command==='browser-forward'?'forward':command==='browser-refresh'?'refresh':null;if(action){event.preventDefault();window.webContents.send('lumina:app-shortcut',action);}});
  window.webContents.on('before-input-event',(event,input)=>{if(input.type==='keyDown' && input.key==='F5'){event.preventDefault();if(!input.isAutoRepeat)window.webContents.send('lumina:app-shortcut','refresh');return;}if(input.type==='keyDown' && input.key==='Escape' && viewerWindows.has(window.id)){event.preventDefault();window.webContents.send('lumina:viewer-escape');}});
  window.on('closed',()=>viewerWindows.delete(window.id));
  window.webContents.on('console-message', (_event, _level, message, line, source) => writeLog(`renderer ${source}:${line} ${message}`));
  window.webContents.on('did-finish-load', () => {
    writeLog('renderer did-finish-load');
    // A hidden main window may not emit ready-to-show until revealed.
    // showMain still waits for the renderer's explicit startup-ready event.
    loaded=true;showMain();
  });
  window.webContents.on('dom-ready', () => writeLog('renderer dom-ready'));
  window.webContents.on('did-fail-load', (_event, code, description, url,mainFrame) => {writeLog(`renderer did-fail-load code=${code} description=${description} url=${url}`);if(mainFrame&&!shown&&code!==-3){loadFailed=true;startupScreen?.update({phase:'error',message:'界面加载失败，请重试或退出后重新打开。'});}});
  window.webContents.on('render-process-gone',()=>{if(!shown){loadFailed=true;startupScreen?.update({phase:'error',message:'界面初始化中断，请重试。'});}});
  if (process.env.VITE_DEV_SERVER_URL) void window.loadURL(process.env.VITE_DEV_SERVER_URL).catch((error) => writeLog(`loadURL failed: ${error instanceof Error ? error.message : String(error)}`));
  else void window.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html')).catch((error) => writeLog(`loadFile failed: ${error instanceof Error ? error.message : String(error)}`));
}

app.on('before-quit',()=>{void user4Diagnostics?.close();});
app.whenReady().then(() => {
  user4Diagnostics=new User4Diagnostics(path.join(app.getPath('userData'),'lumina-user4-diagnostic.log'),app.getVersion());
  writeLog('app ready');
  mkdirSync(path.join(app.getPath('userData'), 'data'), { recursive: true });
  registerMediaProtocol();
  const loginRecords=new LoginRecords(path.join(app.getPath('userData'),'login-records.json'),{available:()=>safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend()!=='basic_text'),encrypt:text=>safeStorage.encryptString(text),decrypt:bytes=>safeStorage.decryptString(bytes)},sendCommand);
  ipcMain.handle('lumina:login-records',(event,input:unknown)=>{if(event.sender!==mainWindow?.webContents||event.senderFrame!==event.sender.mainFrame)throw new Error('无法从此窗口访问登录记录');return loginRecords.handle(input);});
  ipcMain.handle('lumina:command', async (_event, command: unknown) => {
    writeLog(`ipc command ${JSON.stringify(/^(security|recovery|vault|audit|lan)\./u.test(String((command as any)?.type??''))?{type:(command as any).type}:command)}`);
    const value=command as any;
    if(value?.type==='security.login')return loginRecords.handle({action:'login',username:value.username,password:value.password});
    const previous=value?.type==='security.changePassword'?await sendCommand({type:'security.status'}) as any:null;
    const language=nativeLanguage(),searchable=['media.search','media.timeline','media.filteredStats','media.nameSuggestions','albums.media','albums.filteredStats','albums.candidates','tags.media','tags.filteredStats','geo.media','geo.stats','geo.timeline','geo.ids'];
    const result=await sendCommand(searchable.includes(value?.type)?{...value,searchLanguage:language}:value?.type==='media.playlist'?{...value,source:{...value.source,searchLanguage:language}}:command);
    try{
      if(value?.type==='security.setup'||value?.type==='security.enable')await loginRecords.identity(result as any);
      if(value?.type==='security.logout')await loginRecords.stopAuto();
      if(value?.type==='security.disable')await loginRecords.clearCredentials();
      if(value?.type==='security.changePassword'&&previous?.user)await loginRecords.invalidate(previous.user.id);
      if(value?.type==='recovery.resetPassword')await loginRecords.invalidate(value.id);
      if(value?.type==='recovery.setAccount')await loginRecords.invalidate(value.id);
      if(value?.type==='security.resetPassword')await loginRecords.invalidate(value.id);
      if(value?.type==='security.delete')await loginRecords.invalidate(value.id,true);
      if(value?.type==='security.update'){if(!value.enabled)await loginRecords.invalidate(value.id);if(value.displayName)await loginRecords.rename(value.id,value.displayName);}
    }catch{writeLog('login record update failed; account operation completed');}
    return result;
  });
  ipcMain.handle('lumina:memory-pressure',event=>{if(event.sender!==mainWindow?.webContents)return 0;const pid=event.sender.getOSProcessId();return (app.getAppMetrics().find(row=>row.pid===pid)?.memory.workingSetSize??0)*1024;});
  ipcMain.handle('lumina:thumbnail', async (_event, input: string|{mediaId:string;retry?:boolean}) => {
    const mediaId=typeof input==='string'?input:input.mediaId,retry=typeof input==='string'?false:input.retry===true;
    const result = await sendCommand({ type: 'media.thumbnail', id: mediaId, retry, width: 480, height: 320 }) as { cachePath: string };
    return `lumina-media://thumbnail/${encodeURIComponent(mediaId)}?v=${encodeURIComponent(path.basename(result.cachePath))}`;
  });
  ipcMain.handle('lumina:recovery-folder',async(event,input:unknown)=>{
    if(event.sender!==mainWindow?.webContents||event.senderFrame!==event.sender.mainFrame)throw new Error('无法从此窗口进行救援操作');
    await sendCommand({type:'recovery.accounts',recoveryCode:(input as any)?.recoveryCode});
    const result=await dialog.showOpenDialog({properties:['openDirectory','createDirectory']});return result.canceled?null:result.filePaths[0]??null;
  });
  ipcMain.handle('lumina:pick-folder', async () => {
    const status=await sendCommand({type:'security.status'}) as any;if(!status.user)throw new Error('请先登录本地账号');if(status.user.role!=='admin'&&(!status.user.permissions.download||!status.user.permissions.export))throw new Error('当前账号没有此操作权限');
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  ipcMain.handle('lumina:pick-import',async(_event,kind:unknown)=>{
    const status=await sendCommand({type:'security.status'}) as any;if(status.user?.role!=='admin')throw new Error('此操作仅管理员可用');
    if(kind!=='files'&&kind!=='folders')throw new Error('无效的导入方式');
    const result=await dialog.showOpenDialog({title:kind==='files'?nativeText('选择导入的照片或视频'):nativeText('批量选择导入文件夹'),properties:kind==='files'?['openFile','multiSelections']:['openDirectory','multiSelections']});
    return result.canceled?[]:result.filePaths;
  });
  ipcMain.handle('lumina:clipboard-import',async()=>{
    const status=await sendCommand({type:'security.status'}) as any;if(status.user?.role!=='admin')throw new Error('此操作仅管理员可用');
    const files=await readWindowsFileList();if(files.length)return files;
    const image=clipboard.readImage();if(image.isEmpty())return [];
    const bytes=image.toPNG();if(bytes.length>32*1024*1024)throw new Error('剪贴板图片超过32MB，请保存为文件后导入');
    const inbox=path.join(app.getPath('userData'),'import-inbox');mkdirSync(inbox,{recursive:true});const file=path.join(inbox,`lumina-clipboard-${randomUUID()}.png`);await writeFile(file,bytes,{flag:'wx'});return [file];
  });
  ipcMain.handle('lumina:native', async (_event, input: { action?: string; mediaIds?: unknown; directory?: unknown; displayId?:unknown; dimmed?:unknown; color?:unknown; language?:unknown;closeBehavior?:unknown;requestId?:unknown;choice?:unknown }) => {
    const owner=BrowserWindow.fromWebContents(_event.sender);
    if(input.action==='window-close-choice'){if(owner!==mainWindow||_event.senderFrame!==_event.sender.mainFrame)throw Error('无法从此窗口选择关闭方式');return windowTray?.choose(owner,input.requestId,input.choice);}
    if(input.action==='window-preferences'||input.action==='set-window-preferences'){if(owner!==mainWindow||_event.senderFrame!==_event.sender.mainFrame)throw Error('无法从此窗口修改关闭方式');return input.action==='window-preferences'?windowTray?.settings():windowTray?.configure(input.closeBehavior);}
    if(input.action==='export-lan-certificate'){
      if(owner!==mainWindow||_event.senderFrame!==_event.sender.mainFrame)throw Error('无法从此窗口导出证书');
      const value=await sendCommand({type:'lan.certificate'}) as {certificate:string};
      const result=await dialog.showSaveDialog(owner,{title:nativeText('导出手机信任证书'),defaultPath:'Lumina-LAN-CA.cer',filters:[{name:'CA certificate',extensions:['cer']}]});
      if(result.canceled||!result.filePath)return {saved:false};await writeFile(result.filePath,Buffer.from(value.certificate,'base64'));return {saved:true};
    }
    if(input.action==='get-language')return {language:nativeLanguage()};
    if(input.action==='set-language'){saveNativeLanguage(input.language);windowTray?.refreshMenu();return {ok:true};}
    if(input.action==='restart-for-migration'){
      const status=await sendCommand({type:'database.status'}) as {pending:unknown;ready:boolean};
      if(!status.pending)throw new Error('没有待执行的数据库迁移。');
      if(!status.ready)throw new Error('请先暂停或完成正在运行的任务，再安排迁移。');
      app.relaunch();app.quit();return {ok:true};
    }
    if(input.action==='restart-for-restore'){
      const status=await sendCommand({type:'backup.status'}) as {pending:boolean};
      if(!status.pending)throw new Error('没有待恢复的备份');
      app.relaunch();app.quit();return {ok:true};
    }
    if(input.action==='dim-window-controls'){if(typeof input.dimmed!=='boolean')throw new Error('无效的窗口状态');if(owner){if(input.dimmed)viewerWindows.add(owner.id);else viewerWindows.delete(owner.id);}return {ok:true};}
    if(input.action==='window-controls-style'){
      if(typeof input.color!=='string' || !/^#[0-9a-f]{6}$/iu.test(input.color))throw new Error('无效的窗口颜色');
      const rgb=[1,3,5].map(index=>parseInt((input.color as string).slice(index,index+2),16));
      const light=rgb[0]!*.2126+rgb[1]!*.7152+rgb[2]!*.0722>145;
      if(owner && process.platform==='win32')owner.setTitleBarOverlay({color:input.color,symbolColor:light?'#5d6c7b':'#dce5f2',height:48});
      return {ok:true};
    }
    if(input.action==='idle-state')return {seconds:powerMonitor.getSystemIdleTime(),focused:owner?.isFocused() && owner.isVisible()};
    if(input.action==='displays')return screen.getAllDisplays().map((display)=>({id:display.id,label:display.label || `${display.size.width} × ${display.size.height}`,primary:display.id===screen.getPrimaryDisplay().id}));
    if(input.action==='move-display') {
      const target=screen.getAllDisplays().find((display)=>display.id===input.displayId);if(!owner || !target)throw new Error('显示器已断开，请重新选择');
      if(!displayOrigins.has(owner.id))displayOrigins.set(owner.id,{bounds:owner.getBounds(),maximized:owner.isMaximized()});
      if(owner.isMaximized())owner.unmaximize();owner.setBounds(target.bounds);return {ok:true};
    }
    if(input.action==='restore-display') {
      if(owner){const original=displayOrigins.get(owner.id);if(original){displayOrigins.delete(owner.id);owner.setBounds(original.bounds);if(original.maximized)owner.maximize();}}return {ok:true};
    }
    if(input.action==='pick-music') {
      const result=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:nativeText('背景音乐'),extensions:['mp3','wav','ogg','m4a','flac']}]});if(result.canceled || !result.filePaths[0])return null;
      const file=result.filePaths[0];if((await stat(file)).size>64*1024*1024)throw new Error('请选择 64 MB 以内的背景音乐');
      const mime=({'.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4','.flac':'audio/flac'} as Record<string,string>)[path.extname(file).toLowerCase()];if(!mime)throw new Error('不支持的音乐格式');
      const bytes=await readFile(file);await writeFile(path.join(app.getPath('userData'),'slideshow-music.json'),JSON.stringify({file}));
      return {name:path.basename(file),url:`data:${mime};base64,${bytes.toString('base64')}`};
    }
    if(input.action==='last-music') {
      try {const {file}=JSON.parse(await readFile(path.join(app.getPath('userData'),'slideshow-music.json'),'utf8'));if(typeof file!=='string' || !path.isAbsolute(file))return null;
        const mime=({'.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4','.flac':'audio/flac'} as Record<string,string>)[path.extname(file).toLowerCase()];if(!mime || (await stat(file)).size>64*1024*1024)return null;
        return {name:path.basename(file),url:`data:${mime};base64,${(await readFile(file)).toString('base64')}`};
      }catch{return null;}
    }
    if(input.action==='forget-music'){await unlink(path.join(app.getPath('userData'),'slideshow-music.json')).catch(()=>{});return {ok:true};}
    if (input.action === 'pick-subtitle') {
      const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: nativeText('字幕'), extensions: ['vtt','srt'] }] });
      if (result.canceled || !result.filePaths[0]) return null;
      const file=result.filePaths[0];if((await stat(file)).size>8*1024*1024)throw new Error('字幕文件过大，请选择 8 MB 以内的文本字幕');
      const bytes=await readFile(file);let text=bytes.toString('utf8').replace(/^\uFEFF/u,'');if(text.includes('\uFFFD'))text=new TextDecoder('gb18030').decode(bytes);
      if(path.extname(file).toLowerCase()==='.srt')text='WEBVTT\n\n'+text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/gu,'$1.$2');
      return `data:text/vtt;base64,${Buffer.from(text,'utf8').toString('base64')}`;
    }
    if (input.action === 'open-export') {
      const status=await sendCommand({type:'security.status'}) as any;if(!status.user)throw new Error('请先登录本地账号');if(status.user.role!=='admin'&&(!status.user.permissions.download||!status.user.permissions.export))throw new Error('当前账号没有此操作权限');
      if (typeof input.directory !== 'string' || !(await stat(input.directory)).isDirectory()) throw new Error('导出目录不可用');
      const error = await shell.openPath(input.directory); if (error) throw new Error(error); return { ok: true };
    }
    if (!Array.isArray(input.mediaIds) || !input.mediaIds.length || input.mediaIds.length > 10000 || !input.mediaIds.every((id) => typeof id === 'string' && id.length <= 128)) throw new Error('媒体参数无效');
    if(input.action==='open-with'){
      if(_event.sender!==mainWindow?.webContents||_event.senderFrame!==_event.sender.mainFrame)throw new Error('无法从此窗口选择播放器');
      if(input.mediaIds.length!==1)throw new Error('请选择一个视频');
      await sendCommand({type:'access.external',action:'open-original',mediaIds:input.mediaIds});
      const selected=await dialog.showOpenDialog(owner!,{title:nativeText('选择播放器程序'),properties:['openFile'],filters:[{name:nativeText('播放器程序'),extensions:['exe']}]});
      if(selected.canceled||!selected.filePaths[0])return {opened:false};
      const executable=selected.filePaths[0];if(!path.isAbsolute(executable)||path.extname(executable).toLowerCase()!=='.exe'||!(await stat(executable)).isFile())throw new Error('请选择有效的播放器程序');
      await sendCommand({type:'access.external',action:'open-original',mediaIds:input.mediaIds});
      const media=await sendCommand({type:'media.filePath',id:input.mediaIds[0]}) as {absolutePath:string};
      await launchExternalPlayer(executable,media.absolutePath);return {opened:true};
    }
    if (input.action === 'open-original' || input.action === 'show-file') {
      await sendCommand({type:'access.external',action:input.action,mediaIds:input.mediaIds});
      const result = await sendCommand({ type: 'media.filePath', id: input.mediaIds[0] }) as { absolutePath: string };
      if (input.action === 'show-file') shell.showItemInFolder(result.absolutePath);
      else { const error = await shell.openPath(result.absolutePath); if (error) throw new Error(error); } return { ok: true };
    }
    if (input.action !== 'copy' && input.action !== 'copy-original') throw new Error('不支持的操作');
    await sendCommand({type:'access.external',action:input.action,mediaIds:input.mediaIds});
    const media = await sendCommand({ type: 'media.delivery', mediaIds: input.mediaIds }) as Array<{ id: string; kind: string; absolutePath: string }>;
    let imagePath: string | undefined;
    if (input.action === 'copy' && media.length === 1 && media[0]!.kind === 'photo') imagePath = (await sendCommand({ type: 'media.previewPath', id: media[0]!.id }) as { cachePath: string }).cachePath;
    await copyWindowsFiles(media.map((item) => item.absolutePath), imagePath); return { ok: true };
  });
  const externalDrag=createExternalDragController(async request=>{await sendCommand({type:'access.external',action:'drag',mediaIds:request.mediaIds});return sendCommand({type:'media.delivery',...request}) as Promise<Array<{absolutePath:string}>>;});
  ipcMain.handle('lumina:drag', (event,input:unknown) => {
    if(!BrowserWindow.fromWebContents(event.sender) || event.senderFrame!==event.sender.mainFrame)throw new Error('无法从此窗口拖出媒体');
    return externalDrag(event.sender.id,input,async files=>{
      // Reuse the shared thumbnail cache, including video posters. A slow or
      // missing thumbnail must not hold up dragging the original files.
      const thumbnail=await Promise.race([
        sendCommand({type:'media.thumbnail',id:parseExternalDrag(input).mediaIds[0]}).then(value=>nativeImage.createFromPath((value as {cachePath:string}).cachePath)).catch(()=>undefined),
        new Promise<undefined>(resolve=>{const timer=setTimeout(()=>resolve(undefined),200);timer.unref();}),
      ]);
      if(event.sender.isDestroyed())throw new Error('拖出窗口已关闭');
      const icon=createMediaDragIcon(thumbnail,files.length);
      event.sender.startDrag({file:files[0]!,files,icon});
    });
  });
  try { createWindow(); } catch (error) { writeLog(`createWindow failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`); }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow();else windowTray?.restore(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {windowTray?.beginQuit();core?.kill();});
app.on('will-quit',()=>windowTray?.dispose());
