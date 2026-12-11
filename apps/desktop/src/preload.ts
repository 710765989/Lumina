import {libraryChange,type LibraryChange} from '@lumina/contracts';
import {createImageMemoryCleanup} from './image-memory.js';
import { contextBridge, ipcRenderer,webUtils,webFrame } from 'electron';
import {singleFlight} from './single-flight.js';
const invokeOnce=singleFlight();
const invoke=(channel:string,input?:unknown)=>invokeOnce(channel+':'+JSON.stringify(input),()=>ipcRenderer.invoke(channel,input));

const imageMemory=createImageMemoryCleanup({resources:()=>webFrame.getResourceUsage(),residentBytes:async()=>Number(await invoke('lumina:memory-pressure')),clear:()=>webFrame.clearCache()});
let windowVisible=!document.hidden;const visibilityListeners=new Set<()=>void>();
ipcRenderer.on('lumina:window-visibility',(_event,visible:boolean)=>{windowVisible=visible===true;for(const listener of visibilityListeners)listener();if(!windowVisible)imageMemory.request('window-hidden');});
window.addEventListener('unload',()=>imageMemory.dispose(),{once:true});
contextBridge.exposeInMainWorld('lumina', {
  onWindowCloseRequest:(callback:(value:{id:string;error?:string})=>void)=>{const listener=(_event:unknown,value:{id:string;error?:string})=>callback(value);ipcRenderer.on('lumina:window-close-request',listener);return()=>ipcRenderer.removeListener('lumina:window-close-request',listener);},
  isWindowVisible:()=>windowVisible,
  onWindowVisibility:(callback:()=>void)=>{visibilityListeners.add(callback);return()=>visibilityListeners.delete(callback);},
  releaseImageMemory:(reason:string)=>imageMemory.request(reason),
  imageMemoryUsage:()=>imageMemory.stats(),
  startup:(status:unknown)=>ipcRenderer.send('lumina:startup',status),
  startupAction:(action:'retry'|'quit')=>ipcRenderer.send('lumina:startup-action',action),
  onStartupStatus:(callback:(status:any)=>void)=>{const listener=(_event:unknown,status:unknown)=>callback(status);ipcRenderer.on('lumina:startup-status',listener);return()=>ipcRenderer.removeListener('lumina:startup-status',listener);},
  onStartupRetry:(callback:()=>void)=>{const listener=()=>callback();ipcRenderer.on('lumina:startup-retry',listener);return()=>ipcRenderer.removeListener('lumina:startup-retry',listener);},
  loginRecords:(input:unknown)=>invoke('lumina:login-records',input),
  command: (command: unknown) => invoke('lumina:command', command),
  onVaultChanged:(callback:(change:import('@lumina/contracts').VaultChange)=>void)=>{const listener=(_event:unknown,change:import('@lumina/contracts').VaultChange)=>{if(change.mediaIds.length)webFrame.clearCache();callback(change);};ipcRenderer.on('lumina:vault-content-changed',listener);return()=>ipcRenderer.removeListener('lumina:vault-content-changed',listener);},
  onSecurityChanged:(callback:()=>void)=>{const listener=()=>{webFrame.clearCache();callback();};ipcRenderer.on('lumina:security-changed',listener);return()=>ipcRenderer.removeListener('lumina:security-changed',listener);},
  thumbnail: (mediaId: string,retry=false) => invoke('lumina:thumbnail', {mediaId,retry}) as Promise<string>,
  mediaUrl: (kind: 'live' | 'thumbnail' | 'original' | 'preview' | 'playback' | 'hover', mediaId: string) => `lumina-media://${kind}/${encodeURIComponent(mediaId)}`,
  pickRecoveryFolder:(recoveryCode:string)=>invoke('lumina:recovery-folder',{recoveryCode}) as Promise<string|null>,
  pickFolder: () => invoke('lumina:pick-folder') as Promise<string | null>,
  pickImport:(kind:'files'|'folders')=>invoke('lumina:pick-import',kind) as Promise<string[]>,
  clipboardFiles:()=>invoke('lumina:clipboard-import') as Promise<string[]>,
  filePaths:(files:File[])=>files.map(file=>webUtils.getPathForFile(file)).filter(Boolean),
  onViewerEscape: (callback:()=>void)=>{const listener=()=>callback();ipcRenderer.on('lumina:viewer-escape',listener);return()=>ipcRenderer.removeListener('lumina:viewer-escape',listener);},
  onAppShortcut:(callback:(action:'back'|'forward'|'refresh')=>void)=>{const listener=(_event:unknown,action:'back'|'forward'|'refresh')=>callback(action);ipcRenderer.on('lumina:app-shortcut',listener);return()=>ipcRenderer.removeListener('lumina:app-shortcut',listener);},
  native: (input: unknown) => invoke('lumina:native', input),
  startDrag: (mediaIds: string[], options?: {includeHidden?:boolean}) => invoke('lumina:drag', {mediaIds,includeHidden:options?.includeHidden ?? false}) as Promise<{count:number}>,
  onLibraryChanged: (callback: (change?:LibraryChange) => void) => { const listener = (_event:unknown,change:unknown) => callback(libraryChange(change)); ipcRenderer.on('lumina:library-changed', listener); return () => ipcRenderer.removeListener('lumina:library-changed', listener); },
});
