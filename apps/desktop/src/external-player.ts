import {spawn} from 'node:child_process';
export async function launchExternalPlayer(executable:string,file:string,launch:typeof spawn=spawn){
 return new Promise<void>((resolve,reject)=>{
  const child=launch(executable,[file],{shell:false,detached:true,stdio:'ignore',windowsHide:true});
  child.once('error',()=>reject(new Error('无法启动所选播放器，请确认程序可用')));
  child.once('spawn',()=>{child.unref();resolve();});
 });
}
