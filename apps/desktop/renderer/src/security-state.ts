import {useSyncExternalStore} from 'react';
import type {Capability,SecurityStatus} from '@lumina/contracts';
let status:SecurityStatus={enabled:false,configured:false,user:null,expiresAt:null};
const listeners=new Set<()=>void>();
export function updateSecurity(value:SecurityStatus){if(JSON.stringify(value)===JSON.stringify(status))return;status=value;for(const listener of listeners)listener();}
export function useSecurity(){return useSyncExternalStore(listener=>{listeners.add(listener);return()=>listeners.delete(listener);},()=>status);}
export function allowed(permission:'admin'|Capability){return !status.enabled||status.user?.role==='admin'||permission!=='admin'&&Boolean(status.user?.permissions[permission]);}
export function securityChanged(){window.dispatchEvent(new Event('lumina-security-refresh'));}

let logoutWork:Promise<void>|undefined;
export function logoutLocalAccount(){
 if(logoutWork)return logoutWork;
 logoutWork=Promise.resolve().then(()=>window.lumina.command({type:'security.logout'})).then(value=>{
  window.dispatchEvent(new CustomEvent('lumina-logout-finished',{detail:{status:value}}));
 },error=>{window.dispatchEvent(new CustomEvent('lumina-logout-finished',{detail:{error}}));throw error;}).finally(()=>{logoutWork=undefined;});
 window.dispatchEvent(new Event('lumina-logout-started'));return logoutWork;
}
