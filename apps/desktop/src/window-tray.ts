import {app,BrowserWindow,Tray,Menu,nativeImage} from 'electron';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {readCloseBehavior,saveCloseBehavior,type CloseBehavior} from './window-preferences.js';
export class WindowTray{
 private tray?:Tray;private asking=false;private quitting=false;
 private request?:{id:string;windowId:number};
 private preferences=path.join(app.getPath('userData'),'window-preferences.json');
 constructor(private getWindow:()=>BrowserWindow|undefined,private icon:string,private onError:(message:string)=>void,private text:(key:string)=>string){}
 settings(){return {closeBehavior:readCloseBehavior(this.preferences)};}
 start(){try{this.ensureTray();}catch(error){this.onError(String(error));}}
 configure(value:unknown){saveCloseBehavior(this.preferences,value);return this.settings();}
 beginQuit(){this.quitting=true;}
 restore(){const window=this.getWindow();if(!window||window.isDestroyed())return;if(window.isMinimized())window.restore();window.setSkipTaskbar(false);window.show();window.focus();}
 private ensureTray(){
  if(this.tray&&!this.tray.isDestroyed())return;
  const image=nativeImage.createFromPath(this.icon);if(image.isEmpty())throw Error('无法创建托盘图标，请重新解压完整运行包。');
  this.tray=new Tray(image.resize({width:20,height:20}));this.tray.setToolTip('Lumina');
  this.tray.on('click',()=>this.restore());this.tray.on('double-click',()=>this.restore());
  this.refreshMenu();
 }
 refreshMenu(){this.tray?.setContextMenu(Menu.buildFromTemplate([{label:this.text('打开 Lumina'),click:()=>this.restore()},{type:'separator'},{label:this.text('退出 Lumina（停止局域网服务）'),click:()=>app.quit()}]));}
 private hide(window:BrowserWindow){this.ensureTray();window.hide();window.setSkipTaskbar(true);}
 cancelRequest(){this.asking=false;this.request=undefined;}
 choose(window:BrowserWindow,id:unknown,choice:unknown){
  if(!this.request||this.request.windowId!==window.id||id!==this.request.id||!['tray','quit','cancel'].includes(String(choice)))throw Error('关闭选项已失效，请重新点击关闭按钮。');
  if(choice==='cancel'){this.cancelRequest();return {ok:true};}
  const behavior=choice as CloseBehavior;
  if(behavior==='tray')this.ensureTray();saveCloseBehavior(this.preferences,behavior);
  this.cancelRequest();if(behavior==='tray')this.hide(window);else app.quit();return {ok:true};
 }
 close(event:{preventDefault:()=>void},window:BrowserWindow,ready:boolean){
  if(this.quitting||!ready)return;event.preventDefault();if(this.asking)return;
  const choice=readCloseBehavior(this.preferences);
  if(choice==='quit'){app.quit();return;}
  if(choice==='tray'){try{this.hide(window);}catch(error){this.onError(String(error));}return;}
  this.asking=true;
  this.request={id:randomUUID(),windowId:window.id};window.webContents.send('lumina:window-close-request',{id:this.request.id});
 }
 dispose(){this.tray?.destroy();this.tray=undefined;}
}
