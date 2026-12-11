export function appleMobile(nav:Pick<Navigator,'userAgent'|'platform'|'maxTouchPoints'>=navigator){return /iPhone|iPad|iPod/iu.test(nav.userAgent)||nav.platform==='MacIntel'&&nav.maxTouchPoints>1;}
export function appleChrome(nav:Pick<Navigator,'userAgent'>=navigator){return /CriOS\//iu.test(nav.userAgent);}
