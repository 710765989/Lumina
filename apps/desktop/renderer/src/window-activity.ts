import {useSyncExternalStore} from 'react';
export const desktopVisible=()=>document.documentElement.dataset.startup!=='ready'||!document.hidden&&window.lumina.isWindowVisible();
function subscribe(listener:()=>void){const stop=window.lumina.onWindowVisibility(listener);document.addEventListener('visibilitychange',listener);return()=>{stop();document.removeEventListener('visibilitychange',listener);};}
export const useDesktopVisible=()=>useSyncExternalStore(subscribe,desktopVisible,()=>true);
