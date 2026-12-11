import {readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import path from 'node:path';
export type CloseBehavior='ask'|'tray'|'quit';
export function readCloseBehavior(file:string):CloseBehavior{
 try{const value=JSON.parse(readFileSync(file,'utf8')).closeBehavior;return value==='tray'||value==='quit'?value:'ask';}catch{return 'ask';}
}
export function saveCloseBehavior(file:string,value:unknown):CloseBehavior{
 if(value!=='ask'&&value!=='tray'&&value!=='quit')throw Error('无效的关闭方式');
 mkdirSync(path.dirname(file),{recursive:true});const temporary=file+'.tmp';writeFileSync(temporary,JSON.stringify({closeBehavior:value}));renameSync(temporary,file);return value;
}
