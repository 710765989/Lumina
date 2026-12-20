import {app} from 'electron';
import {writeFileSync,mkdirSync,renameSync} from 'node:fs';
import path from 'node:path';
import {readLanguagePreference,type UiLanguage} from './language-preference.js';
let current:UiLanguage|undefined;
const file=()=>path.join(app.getPath('userData'),'ui-language.json');
export function nativeLanguage():UiLanguage {
 if(current)return current;
 return current=readLanguagePreference(file(),app.isPackaged?path.dirname(process.execPath):undefined);
}
export function saveNativeLanguage(language:unknown){
 if(!['zh-CN','en','ja'].includes(String(language)))throw Error('Invalid UI language');
 mkdirSync(path.dirname(file()),{recursive:true});
 const temporary=file()+'.tmp';writeFileSync(temporary,JSON.stringify({language}));renameSync(temporary,file());current=language as UiLanguage;
}
const texts:Record<string,[string,string]>={
 "导出手机信任证书":["Export phone trust certificate", "スマートフォン用証明書をエクスポート"],
 "取消":["Cancel", "キャンセル"],
 "正在准备数据库迁移…":["Preparing to move the database…","データベースの移行を準備中…"],
 "正在复制索引数据库…":["Copying the library database…","データベースをコピー中…"],
 "正在校验数据库副本…":["Verifying the database copy…","コピーを検証中…"],
 "迁移后的数据库不可用，请接入原磁盘后重试。":["Reconnect the drive containing the moved database and retry.","移行先のディスクを接続し、再試行してください。"],
 "数据迁移配置无法读取，请检查用户数据目录。":["Check the user data folder. The database location cannot be read.","移行設定を読み取れません。ユーザーデータのフォルダーを確認してください。"],
 "隐藏到系统托盘后，局域网查看和后台任务继续运行。退出软件会停止局域网服务。本次选择会被记住，可在“常规 → 窗口与后台运行”中修改。":["LAN viewing and background tasks continue in the system tray. Quitting stops the LAN service. Your choice will be saved. Change it under General → Window and background behavior.", "システムトレイに格納するとLAN閲覧とバックグラウンドタスクは継続します。終了するとLANサービスが停止します。選択は保存され、「一般 → ウィンドウとバックグラウンド動作」で変更できます。"],
 "关闭窗口后如何运行？":["What should happen when you close the window?", "ウィンドウを閉じた後の動作を選択してください"],
 "关闭 Lumina":["Close Lumina", "Luminaを閉じる"],
 "退出 Lumina（停止局域网服务）":["Quit Lumina (stop LAN service)", "Luminaを終了（LANサービス停止）"],
 "打开 Lumina":["Open Lumina", "Luminaを開く"],
 "点击右下角 Lumina 图标可恢复窗口；右键托盘图标可退出软件。退出后手机将无法连接。":["Click the Lumina tray icon to restore the window, or right-click it to quit. Phones cannot connect after quitting.", "トレイのLuminaアイコンをクリックすると画面が戻ります。右クリックで終了できます。終了後はスマートフォンから接続できません。"],
 "退出软件":["Quit Lumina", "Luminaを終了"],
 "隐藏到系统托盘":["Hide to system tray", "システムトレイに格納"],
 "每次询问":["Ask each time", "毎回確認する"],
 "点击窗口关闭按钮":["When closing the window", "ウィンドウを閉じるとき"],
 "隐藏到系统托盘时保持局域网查看和后台任务运行，暂停界面轮询及媒体预览。":["Keep LAN viewing and background tasks running in the system tray while pausing interface polling and media previews.", "システムトレイに格納するとLAN閲覧とバックグラウンドタスクを継続し、画面の定期更新とメディアプレビューを停止します。"],
 "窗口与后台运行":["Window and background behavior", "ウィンドウとバックグラウンド動作"],
 '光匣 Lumina · 正在启动':['Lumina · Starting','Lumina · 起動中'],
 '光匣':['Lumina','Lumina'],
 '正在读取图库索引…':['Reading library index…','ライブラリの登録情報を読み込み中…'],
 '正在准备首屏缩略图…':['Preparing visible thumbnails…','最初のサムネイルを準備中…'],
 '准备好后自动进入图库':['The library will open when ready','準備ができ次第、ライブラリを開きます'],
 '暂时无法打开图库':['Unable to open the library','ライブラリを開けません'],
 '图库正在被其他 Lumina 进程使用，请先关闭另一个 Lumina 窗口后重试。':['Another Lumina process is using this library. Close the other Lumina window and retry.','別のLuminaプロセスがライブラリを使用しています。別のウィンドウを閉じて再試行してください。'],
 '后台服务已中断，请重新启动软件后重试。':['The background service stopped. Restart Lumina and try again.','バックグラウンドサービスが停止しました。Luminaを再起動してください。'],
 '请重试，或退出后重新打开。':['Try again, or quit and reopen.','再試行するか、終了して再び開いてください。'],
 '退出启动':['Quit startup','起動を終了'],
 '退出':['Quit','終了'],
 '重试':['Retry','再試行'],
 '已准备 ':['Prepared ','準備済み '],
 ' 项':[' items',' 項目'],
 '界面加载失败，请重试或退出后重新打开。':['The interface could not load. Retry or restart the app.','画面を読み込めませんでした。再試行するか再起動してください。'],
 '界面初始化中断，请重试。':['Interface initialization stopped. Try again.','画面の初期化が中断されました。再試行してください。'],
 '选择导入的照片或视频':['Choose photos or videos to import','取り込む写真や動画を選択'],
 '批量选择导入文件夹':['Choose folders to import','取り込むフォルダーを選択'],
 '背景音乐':['Background music','BGM'],
 '字幕':['Subtitles','字幕'],
};
export function nativeText(key:string){const language=nativeLanguage();return language==='zh-CN'?key:texts[key]?.[language==='en'?0:1]??key;}
export function localizeStartupHtml(html:string){
 if(nativeLanguage()==='zh-CN')return html;
 // All replacements are fixed application copy, never filenames or user input.
 for(const key of Object.keys(texts).sort((a,b)=>b.length-a.length))html=html.replaceAll(key,nativeText(key));
 html=html.replace('<small>Lumina</small>','');
 return html.replace('lang="zh-CN"',`lang="${nativeLanguage()}"`);
}
