export type UiTheme='light'|'dark';
const key='lumina.ui.theme';
export function readUiTheme():UiTheme{try{return localStorage.getItem(key)==='dark'?'dark':'light';}catch{return 'light';}}
export function applyUiTheme(theme:UiTheme){document.documentElement.dataset.theme=theme;try{localStorage.setItem(key,theme);}catch{}window.dispatchEvent(new CustomEvent('lumina-theme-changed',{detail:theme}));}
