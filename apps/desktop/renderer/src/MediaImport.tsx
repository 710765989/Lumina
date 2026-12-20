import {t,translateMessage} from './i18n';
import {useEffect,useRef,useState} from 'react';
import {ActionButton,ActionForm} from './ActionControls';
import {useModalEscape} from './useModalEscape';
import {userErrorMessage} from './user-error';
import {bytesText} from './media-types';
type Preferences={directory:string;skipPrompt:boolean};
type SourceSample={name:string;path:string};
type Preview={token:string;total:number;sizeBytes:number;skipped:number;sources:string[];samples:SourceSample[];removedCount:number;removedSamples:SourceSample[]};
type ResolvedRemoval={restored:number;failed:number;preview:Preview|null};
type Conflicts={token:string;count:number;samples:string[]};
type ConflictPolicy='rename'|'skip'|'overwrite';
export function requestImport(mode:'files'|'folders'|'paste'){window.dispatchEvent(new CustomEvent('lumina-import-request',{detail:{mode}}));}
const feedback=(error:unknown)=>window.dispatchEvent(new CustomEvent('lumina-action-error',{detail:userErrorMessage(error)}));
const announce=(id:string)=>window.dispatchEvent(new CustomEvent('lumina-job-started',{detail:{id,kind:'import',began:Date.now()}}));
export function ImportSettings(){
 const [value,setValue]=useState<Preferences>({directory:'',skipPrompt:false}),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{const load=()=>void window.lumina.command({type:'imports.settings'}).then(setValue).catch(error=>setError(userErrorMessage(error)));load();window.addEventListener('lumina-import-settings',load);return()=>window.removeEventListener('lumina-import-settings',load);},[]);
 return <section className="import-settings" aria-label={t("导入设置")}><div className="section-head"><div><h3>{t("导入设置")}</h3><p>{t("复制照片与视频到指定目录，保留来源文件；文件夹递归导入并保留层级。")}</p></div><div className="section-actions"><ActionButton className="ghost" onClick={()=>requestImport('files')}>{t("导入文件")}</ActionButton><ActionButton className="ghost" onClick={()=>requestImport('folders')}>{t("批量导入文件夹")}</ActionButton><ActionButton className="ghost" onClick={()=>requestImport('paste')}>{t("粘贴导入")}</ActionButton></div></div><ActionForm onSubmit={async event=>{event.preventDefault();setBusy(true);setError('');setMessage('');try{setValue(await window.lumina.command({type:'imports.configure',...value}));setMessage(t("导入设置已保存"));}catch(error){setError(userErrorMessage(error));}finally{setBusy(false);}}}><label className="import-path-label">{t("默认导入路径")}<div className="import-path-row"><input aria-label={t("默认导入路径")} placeholder={t("选择或填写导入文件夹…")} value={value.directory} disabled={busy} onChange={event=>setValue({...value,directory:event.target.value})}/><ActionButton type="button" className="ghost" disabled={busy} onClick={async()=>{const directory=await window.lumina.pickFolder();if(directory)setValue({...value,directory});}}>{t("选择文件夹")}</ActionButton></div></label><label className="check-label"><input type="checkbox" checked={value.skipPrompt} disabled={busy} onChange={event=>setValue({...value,skipPrompt:event.target.checked})}/><span>{t("不再提示，以后都导入到此路径")}</span></label><p className="dialog-hint">{t("在图库空白处按 Ctrl+V 粘贴文件或剪贴板图片，也可将本地文件、文件夹直接拖入窗口。导入进度可在任务状态查看。")}</p><ActionButton className="primary" disabled={busy}>{busy?t("正在保存…"):t("保存导入设置")}</ActionButton>{message&&<span className="settings-saved" role="status">{translateMessage(message)}</span>}{error&&<p className="form-error" role="alert">{translateMessage(error)}</p>}</ActionForm></section>;
}
export function ImportController({onNotice}:{onNotice:(message:string)=>void}){
 const [draft,setDraft]=useState<{preview:Preview;directory:string;remember:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preparing,setPreparing]=useState(false),[dragging,setDragging]=useState(false);
 const lock=useRef(false),draftRef=useRef(draft);draftRef.current=draft;
 const [conflicts,setConflicts]=useState<Conflicts|null>(null),[policy,setPolicy]=useState<ConflictPolicy>('rename');
 const close=()=>{const value=draftRef.current;setDraft(null);setConflicts(null);setPolicy('rename');setError('');if(value)void window.lumina.command({type:'imports.discard',token:value.preview.token}).catch(feedback);};
 const modal=useModalEscape<HTMLElement>(close,busy);
 function changeDirectory(directory:string){setError('');setConflicts(null);setPolicy('rename');setDraft(current=>current?{...current,directory}:null);}
 async function start(preview:Preview,directory:string,remember:boolean,conflictPolicy:ConflictPolicy='rename',conflictToken?:string){
  if(!conflictToken){const inspected:Conflicts=await window.lumina.command({type:'imports.conflicts',token:preview.token,directory});if(inspected.count){setDraft({preview,directory,remember});setConflicts(inspected);setPolicy('rename');return;}conflictToken=inspected.token;}
  const result=await window.lumina.command({type:'imports.start',token:preview.token,directory,remember,conflictPolicy,conflictToken});announce(result.id);window.dispatchEvent(new CustomEvent('lumina-import-settings'));setDraft(null);setConflicts(null);setPolicy('rename');
 }
 useEffect(()=>{
  let disposed=false,internalDrag=false;
  const resetDrag=()=>{internalDrag=false;setDragging(false);};
  const startedDrag=()=>{internalDrag=true;setDragging(false);};
  const moved=(event:PointerEvent)=>{if(event.buttons===0)resetDrag();};
  const cancelled=(event:KeyboardEvent)=>{if(event.key==='Escape')resetDrag();};
  async function receive(paths:string[]){if(!paths.length)return;if(lock.current || draftRef.current){feedback(new Error("请先完成当前导入确认"));return;}lock.current=true;setPreparing(true);setError('');try{
   const preferences:Preferences=await window.lumina.command({type:'imports.settings'}),preview:Preview=await window.lumina.command({type:'imports.preview',sources:paths});if(disposed)return;
   if(!preview.removedCount && preferences.skipPrompt && preferences.directory){try{await start(preview,preferences.directory,true);return;}catch(error){setError(userErrorMessage(error));}}
   setDraft({preview,directory:preferences.directory,remember:preferences.skipPrompt});
  }catch(error){if(!disposed)feedback(error);}finally{lock.current=false;if(!disposed)setPreparing(false);}}
  const editable=(target:EventTarget|null)=>target instanceof HTMLElement&&Boolean(target.closest('input,textarea,select,[contenteditable=true]'));
  async function paste(){try{const paths=await window.lumina.clipboardFiles();if(!paths.length){feedback(new Error("剪贴板中没有本地文件或图片"));return;}await receive(paths);}catch(error){feedback(error);}}
  const keydown=(event:KeyboardEvent)=>{if(event.key.toLowerCase()!=='v'||!event.ctrlKey||event.altKey||editable(event.target)||document.querySelector('[role=dialog]'))return;event.preventDefault();void paste();};
  const clipboard=(event:ClipboardEvent)=>{if(editable(event.target)||document.querySelector('[role=dialog]'))return;event.preventDefault();void paste();};
  const files=(event:DragEvent)=>Boolean(event.dataTransfer?.types.includes('Files'));
  const over=(event:DragEvent)=>{if(!files(event))return;event.preventDefault();if(internalDrag){if(event.dataTransfer)event.dataTransfer.dropEffect='none';setDragging(false);return;}if(event.dataTransfer)event.dataTransfer.dropEffect='copy';if(!document.querySelector('[role=dialog]'))setDragging(true);};
  const leave=(event:DragEvent)=>{if(event.relatedTarget===null)setDragging(false);};
  const drop=(event:DragEvent)=>{if(!files(event))return;event.preventDefault();event.stopPropagation();setDragging(false);if(internalDrag){resetDrag();return;}if(document.querySelector('[role=dialog]')){feedback(new Error("请先关闭当前弹窗后再导入"));return;}try{const paths=window.lumina.filePaths(Array.from(event.dataTransfer!.files));if(!paths.length)throw new Error("请拖入本地照片、视频或文件夹");void receive(paths);}catch(error){feedback(error);}};
  const request=(event:Event)=>{const mode=(event as CustomEvent).detail?.mode;if(mode==='paste'){void paste();return;}void window.lumina.pickImport(mode==='folders'?'folders':'files').then(receive).catch(feedback);};
  window.addEventListener('lumina-media-drag-start',startedDrag);window.addEventListener('lumina-media-drag-failed',resetDrag);window.addEventListener('pointerdown',resetDrag,true);window.addEventListener('pointerup',resetDrag);window.addEventListener('pointermove',moved);window.addEventListener('keydown',cancelled);
  window.addEventListener('keydown',keydown);window.addEventListener('paste',clipboard);window.addEventListener('dragover',over);window.addEventListener('dragleave',leave);window.addEventListener('drop',drop);window.addEventListener('lumina-import-request',request);
  return()=>{disposed=true;window.removeEventListener('lumina-media-drag-start',startedDrag);window.removeEventListener('lumina-media-drag-failed',resetDrag);window.removeEventListener('pointerdown',resetDrag,true);window.removeEventListener('pointerup',resetDrag);window.removeEventListener('pointermove',moved);window.removeEventListener('keydown',cancelled);window.removeEventListener('keydown',keydown);window.removeEventListener('paste',clipboard);window.removeEventListener('dragover',over);window.removeEventListener('dragleave',leave);window.removeEventListener('drop',drop);window.removeEventListener('lumina-import-request',request);};
 },[]);
 async function resolveRemoved(restore:boolean){
  if(!draft||busy)return;
  setBusy(true);setError('');
  try{
   const result:ResolvedRemoval=await window.lumina.command({type:'imports.resolveRemoved',token:draft.preview.token,restore});
   setDraft(result.preview?{...draft,preview:result.preview}:null);
   if(result.failed||result.restored)onNotice(result.failed?t('已恢复 {0} 项，{1} 项未恢复。请检查原文件及图库目录是否可用。',[result.restored,result.failed]):t('已从原位置恢复 {0} 项媒体',[result.restored]));
   if(result.preview&&draft.remember&&draft.directory)await start(result.preview,draft.directory,true);
  }catch(error){setError(userErrorMessage(error));}finally{setBusy(false);}
 }
 return <>{preparing&&<div className="import-preparing" role="status">{t("正在准备导入，统计照片与视频…")}</div>}{dragging&&<div className="import-drop-overlay"><strong>{t("松开以导入照片与视频")}</strong><span>{t("支持多个文件或文件夹 · 复制到指定路径")}</span></div>}{draft?.preview.removedCount?<div className="dialog-backdrop"><section ref={modal} role="dialog" aria-modal="true" aria-label={t('恢复已移除的媒体')} className="tag-dialog import-dialog">
  <div className="dialog-head"><strong>{t('恢复已移除的媒体')}</strong><ActionButton className="ghost" aria-label={t('关闭导入')} disabled={busy} onClick={close}>×</ActionButton></div>
  <div className="library-fields">
   <p>{t('本批次有 {0} 项曾从图库移除。要从原位置重新添加吗？',[draft.preview.removedCount])}</p>
   <div className="import-sources">{draft.preview.removedSamples.map(item=><span key={item.path} title={item.path}>{item.name}</span>)}</div>
   <p className="dialog-hint">{t('原位恢复只重新建立索引。原文件保留在原处，之前移除的标签和相册归属需要重新设置。')}</p>
   {busy&&<p role="status">{t('正在处理已移除的媒体…')}</p>}
   {error&&<p className="form-error" role="alert">{translateMessage(error)}</p>}
  </div>
  <div className="dialog-footer library-dialog-actions">
   <ActionButton className="ghost" disabled={busy} onClick={close}>{t('取消')}</ActionButton>
   <ActionButton className="ghost" disabled={busy} onClick={()=>resolveRemoved(false)}>{t('跳过已移除项')}</ActionButton>
   <ActionButton className="primary" disabled={busy} onClick={()=>resolveRemoved(true)}>{t('原位恢复')}</ActionButton>
  </div>
 </section></div>:draft&&<div className="dialog-backdrop"><section ref={modal} role="dialog" aria-modal="true" aria-label={t("导入媒体")} className="tag-dialog import-dialog"><div className="dialog-head"><strong>{t("导入媒体")}</strong><ActionButton className="ghost" aria-label={t("关闭导入")} disabled={busy} onClick={close}>×</ActionButton></div><div className="library-fields"><p className="import-summary">{draft.preview.total}{t("项媒体 ·")}{bytesText(draft.preview.sizeBytes)}{draft.preview.skipped>0&&<small>{t("已跳过")}{draft.preview.skipped}{t("项非媒体或目录链接")}</small>}</p><div className="import-sources">{draft.preview.samples.map(item=><span key={item.path} title={item.path}>{item.name}</span>)}{draft.preview.total>5&&<small>{t("等")}{draft.preview.total}{t("项")}</small>}</div><label className="import-path-label">{t("导入路径")}<div className="import-path-row"><input autoFocus aria-label={t("导入路径")} value={draft.directory} placeholder={t("填写完整目录路径…")} disabled={busy} onChange={event=>{changeDirectory(event.target.value);}}/><ActionButton className="ghost" disabled={busy} onClick={async()=>{const directory=await window.lumina.pickFolder();if(directory)changeDirectory(directory);}}>{t("选择文件夹")}</ActionButton></div></label><label className="check-label"><input type="checkbox" checked={draft.remember} disabled={busy} onChange={event=>setDraft({...draft,remember:event.target.checked})}/><span>{t("不再提示，以后都导入到这个路径下")}</span></label><p className="dialog-hint">{t("可在“常规 → 导入设置”修改。默认填入上次导入路径，未勾选时仍需确认。保留来源文件和目录层级；同名文件会提示选择处理方式。")}</p>{conflicts&&<ImportConflictOptions value={conflicts} policy={policy} disabled={busy} onChange={setPolicy}/>}{error&&<p className="form-error" role="alert">{translateMessage(error)}</p>}</div><div className="dialog-footer"><ActionButton className="ghost" disabled={busy} onClick={close}>{t("取消")}</ActionButton><ActionButton className="primary" disabled={busy||!draft.directory.trim()} onClick={async()=>{setBusy(true);setError('');try{await start(draft.preview,draft.directory,draft.remember,policy,conflicts?.token);}catch(error){setError(userErrorMessage(error));}finally{setBusy(false);}}}>{busy?t("正在检查并准备导入…"):conflicts&&policy==='overwrite'?t("确认覆盖并导入"):t("确认导入")}</ActionButton></div></section></div>}</>;
}

function ImportConflictOptions({value,policy,disabled,onChange}:{value:Conflicts;policy:ConflictPolicy;disabled:boolean;onChange:(value:ConflictPolicy)=>void}){
 return <section className="import-conflicts" aria-label={t("同名文件处理")}><strong>{t("目标目录已有")}{value.count}{t("项同名文件")}</strong><ul>{value.samples.map((name,index)=><li key={index} title={name}>{name}</li>)}</ul>{value.count>value.samples.length&&<small>{t("等")}{value.count}{t("项")}</small>}<div role="radiogroup" aria-label={t("同名文件处理方式")}>{([['rename',t("保留两者"),t("内容相同则复用，不同则自动编号。")],['skip',t("跳过同名文件"),t("保留目标目录中的现有文件。")],['overwrite',t("覆盖同名文件"),t("替换目标文件，来源文件保留；覆盖后无法撤销。")]] as const).map(([key,label,hint])=><label key={key}><input type="radio" name="import-conflict-policy" value={key} checked={policy===key} disabled={disabled} onChange={()=>onChange(key)}/><span>{t(label)}<small>{hint}</small></span></label>)}</div></section>;
}
