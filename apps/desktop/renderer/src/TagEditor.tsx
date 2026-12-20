import {TagParentPicker} from './TagParentPicker';
import {tagSuggestionPaths} from './tag-suggestions';
import {matchesSearch,useTagSearch,japaneseReading} from './localized-search';
import {useLanguage} from './LanguageSettings';
import {t,translateMessage} from './i18n';
import {ActionButton,ActionForm} from './ActionControls';
import {userErrorMessage} from './user-error';
import {useEffect,useMemo,useRef,useState} from 'react';
import {tagParents,tagDescendants,tagLabel,describeTagGraph,tagOccurrences} from '@lumina/contracts';
import type {Tag} from './media-types';
import {useModalEscape} from './useModalEscape';

export function TagEditor({tag,tags,parentId=null,initialName='',onClose,onSaved}:{tag:Tag|'create';tags:Tag[];parentId?:string|null;initialName?:string;onClose:()=>void;onSaved:(result:{id?:string;name?:string})=>Promise<void>}){
  const editing=tag!=='create',directory=editing&&Boolean(tag.directory);
  const typeTags=useMemo(()=>{const rows=tags.filter(row=>Boolean(row.directory)===directory),ids=new Set(rows.map(row=>row.id));return describeTagGraph(rows.map(row=>({...row,parentIds:tagParents(row).filter(id=>ids.has(id))})));},[tags,directory]);
  const language=useLanguage();
  const [name,setName]=useState(editing?tag.name:initialName);const [english,setEnglish]=useState(editing?tag.englishName??'':'');
  const [ime,setIme]=useState(false),[readingBusy,setReadingBusy]=useState(false);const readingVersion=useRef(0);
  const composing=useRef(false),englishManual=useRef(editing&&Boolean(tag.englishName));
  const [parents,setParents]=useState<string[]>((editing?tagParents(tag):parentId?[parentId]:[]).filter(id=>typeTags.some(row=>row.id===id)));
  const [parentQuery,setParentQuery]=useState('');
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const ref=useModalEscape<HTMLFormElement>(onClose,busy);
  const existing=!editing?typeTags.find(row=>row.name.toLocaleLowerCase()===name.trim().toLocaleLowerCase()):undefined;
  const excluded=editing?tagDescendants(tags,tag.id):existing?tagDescendants(tags,existing.id):new Set<string>();
  const candidates=typeTags.filter(row=>!excluded.has(row.id));
  const candidatePaths=useMemo(()=>tagSuggestionPaths(candidates),[typeTags,editing?tag.id:existing?.id]);
  useTagSearch(candidatePaths);
  function canAddParent(id:string){if(!candidates.some(row=>row.id===id))return false;try{const node=editing?tag:existing;describeTagGraph(node?typeTags.map(row=>row.id===node.id?{...row,parentIds:[...parents,id]}:row):[...typeTags,{id:'new-tag',name,parentIds:[...parents,id]}]);return true;}catch{return false;}}
  function changeName(value:string,_isComposing=false){readingVersion.current++;setName(value);}
  useEffect(()=>{const version=++readingVersion.current;if(language!=='ja'||ime||englishManual.current){setReadingBusy(false);return;}let valid=true;setReadingBusy(Boolean(name.trim()));const timer=setTimeout(()=>{void japaneseReading(name.trim()).then(reading=>{if(valid&&version===readingVersion.current&&!englishManual.current)setEnglish(reading.slice(0,100));}).catch(reason=>{if(valid&&version===readingVersion.current)setError(userErrorMessage(reason));}).finally(()=>{if(valid&&version===readingVersion.current)setReadingBusy(false);});},180);return()=>{valid=false;clearTimeout(timer);};},[name,language,ime]);
  return <div className="dialog-backdrop"><ActionForm ref={ref} className="tag-dialog" role="dialog" aria-label={editing?t("编辑标签"):t("新建标签")} onSubmit={async(event)=>{event.preventDefault();if(busy||composing.current)return;setBusy(true);setError('');try{const alias=language==='ja'&&!englishManual.current?await japaneseReading(name.trim()):english;const result=await window.lumina.command(editing?{type:'tags.edit',id:tag.id,name,englishName:alias.slice(0,100),...(!directory?{parentIds:parents}:{})}:{type:'tags.create',name,englishName:alias.slice(0,100),parentIds:parents});await onSaved(result);onClose();}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}}>
    <div className="dialog-head"><strong>{editing?t("编辑标签"):t("新建标签")}</strong><ActionButton className="icon-button" type="button" disabled={busy} onClick={onClose}>×</ActionButton></div>
    <div className="library-fields"><label>{t("Tag 名")}<input aria-label={t("Tag 名")} autoFocus value={name} maxLength={100} disabled={busy} list={editing?undefined:'existing-tag-names'} onCompositionStart={()=>{composing.current=true;setIme(true);readingVersion.current++;}} onCompositionEnd={event=>{composing.current=false;setIme(false);changeName(event.currentTarget.value);}} onChange={event=>changeName(event.target.value,(event.nativeEvent as InputEvent).isComposing)}/></label>{!editing && <datalist id="existing-tag-names">{typeTags.map(row=><option key={row.id} value={row.name}>{tagLabel(row)}</option>)}</datalist>}
    <label>{t("别名")}<input aria-label={t("别名")} value={existing?existing.englishName??'':english} maxLength={100} disabled={busy || Boolean(existing)} placeholder={language==='ja'?t("自动填写平假名，可修改"):t("可选，可用于搜索")} onChange={event=>{englishManual.current=true;readingVersion.current++;setReadingBusy(false);setEnglish(event.target.value);}}/></label>
    {readingBusy && <p className="dialog-hint" role="status">{t("正在生成平假名别名…")}</p>}
    {existing && <p className="dialog-hint">{t("将引用已有标签「")}{tagLabel(existing)}{t("」，保留其现有名称、媒体和其他父标签；不会重复创建标签。")}</p>}
    {editing && Boolean(tag.directory) && <p className="directory-tag-badge">{t("▱ 目录标签 · 层级由目录设置管理")}</p>}<fieldset className="tag-parent-options"><legend>{t("父标签（可多选）")}</legend><p className="dialog-hint">{parents.length?t("已选择 {0} 个父标签", [parents.length]):t("未选择父标签，作为顶级标签显示。")}</p><TagParentPicker paths={candidatePaths} selected={parents} query={parentQuery} onQuery={setParentQuery} disabled={busy||directory} canAdd={canAddParent} onToggle={id=>setParents(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id])}/></fieldset>
    <div className="tag-relation-preview"><strong>{editing?t('修改后的父子关系'):existing?t('引用已有标签'):parents.length?t('新建子标签'):t('新建顶级标签')}</strong>{parents.length?parents.map(id=><p key={id}>{typeTags.find(row=>row.id===id)?.path??typeTags.find(row=>row.id===id)?.name} → <b>{name.trim()||t('新标签')}</b></p>):<p>{name.trim()||t('新标签')}</p>}{editing&&<p>{t('名称和别名会同步到所有引用位置；取消父标签勾选只解除对应关系。')}</p>}</div>
    <p className="dialog-hint">{t("同一标签只保存一份，可被多个父标签引用，也可拥有子标签。最多 5 级，不能循环引用。添加子标签时自动包含所有祖先标签。")}</p>{error && <p className="form-error" role="alert">{translateMessage(error)}</p>}</div>
    <div className="dialog-footer library-dialog-actions"><ActionButton type="button" className="ghost" disabled={busy} onClick={onClose}>{t("取消")}</ActionButton><ActionButton type="submit" className="primary" disabled={busy || !name.trim()}>{existing?t("添加引用"):t("保存")}</ActionButton></div>
  </ActionForm></div>;
}
export function TagDeleteDialog({tag,onClose,onDeleted}:{tag:Tag;onClose:()=>void;onDeleted:(deleteChildren:boolean,referenceOnly?:boolean)=>Promise<void>}){
  const [preview,setPreview]=useState<any>(null);const [mode,setMode]=useState<'reference'|'tag'>(tag.parentId||(tag.parentIds?.length??0)>0?'reference':'tag');const [parent,setParent]=useState(tag.parentId??(tag.rootReference&&(tag.parentIds?.length??0)>0?'__root__':tag.parentIds?.[0]??''));const [cascade,setCascade]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const ref=useModalEscape<HTMLElement>(onClose,busy);
  useEffect(()=>{let valid=true;void window.lumina.command({type:'tags.deletePreview',id:tag.id}).then(result=>{if(valid){setPreview(result);if(!result.parents.length)setMode('tag');}}).catch(reason=>{if(valid)setError(userErrorMessage(reason));});return()=>{valid=false;};},[tag.id]);
  return <div className="dialog-backdrop"><section ref={ref} className="tag-dialog" role="dialog" aria-label={t("删除标签")}><div className="dialog-head"><strong>{t("删除标签 ·")}{tagLabel(tag)}</strong></div><div className="library-fields">
    <label className="check-label"><input type="radio" name="tag-delete-mode" checked={mode==='reference'} disabled={busy || !preview?.parents.length} onChange={()=>setMode('reference')}/>{t("删除引用")}</label>
    {mode==='reference'?<><label>{t("要删除的引用")}<select aria-label={t("要删除的引用")} value={parent} disabled={busy} onChange={event=>setParent(event.target.value)}>{preview?.tag.rootReference&&preview?.parents.length>0&&<option value="__root__">{t("顶级标签 →")}{tagLabel(tag)}</option>}{preview?.parents.map((row:Tag)=><option key={row.id} value={row.id}>{row.path??tagLabel(row)} → {tagLabel(tag)}</option>)}</select></label><p className="dialog-hint">{t("只解除所选父子关系，标签本身、直接关联的媒体和其他引用保留。继承的祖先标签会重新计算；若没有其他父标签，此标签会成为顶级标签。")}</p></>:!preview?.parents.length && <p className="dialog-hint">{t("顶级标签没有可删除的父标签引用。")}</p>}
    <label className="check-label"><input type="radio" name="tag-delete-mode" checked={mode==='tag'} disabled={busy} onChange={()=>setMode('tag')}/>{t("删除整个标签")}</label>
    {!preview&& !error&&<p className="dialog-hint" role="status">{t('正在读取标签层级…')}</p>}
    {preview&&<div className="tag-delete-scope"><strong>{mode==='reference'?t('仅移除当前引用'):cascade&&preview.exclusiveChildren.length?t('父标签及独有子标签将一并删除'):t('仅删除当前标签')}</strong><p>{mode==='reference'?t('标签本身、子标签和媒体文件保留。'):cascade?t('将删除 {0} 个标签，解除 {1} 项媒体的标签关联；不会删除媒体文件。',[preview.exclusiveChildren.length+1,preview.cascadeMediaCount??preview.mediaCount]):t('子标签保留并上移一级，媒体文件保留。')}</p></div>}
    {mode==='tag'&&preview?.children.length>0&&<>{preview.exclusiveChildren.length>0&&<label className="check-label"><input type="checkbox" checked={cascade} disabled={busy} onChange={event=>setCascade(event.target.checked)}/>{t('同时删除本分支独有的 {0} 个子标签',[preview.exclusiveChildren.length])}</label>}{preview.sharedChildren.length>0&&<p className="dialog-hint">{t('{0} 个子标签被其他分支共享，将保留。',[preview.sharedChildren.length])}</p>}</>}
    {preview&&<TagDeleteTree preview={preview} mode={mode} cascade={cascade} parent={parent}/>}
    {mode==='tag'&&(cascade?preview?.cascadeSmartAlbums:preview?.smartAlbums)>0&&<p className="dialog-hint">{t('涉及 {0} 个智能相册，删除的标签会从规则中移除。',[cascade?preview.cascadeSmartAlbums:preview.smartAlbums])}</p>}
    {error && <p role="alert" className="form-error">{translateMessage(error)}</p>}</div><div className="dialog-footer library-dialog-actions"><ActionButton className="ghost" disabled={busy} onClick={onClose}>{t("取消")}</ActionButton><ActionButton className="primary" disabled={busy || !preview || mode==='reference' && !parent} onClick={async()=>{setBusy(true);setError('');try{await window.lumina.command({type:'tags.delete',id:tag.id,mode,parentId:mode==='reference'?(parent==='__root__'?null:parent):undefined,deleteChildren:mode==='tag' && cascade});await onDeleted(mode==='tag' && cascade,mode==='reference');onClose();}catch(reason){setError(userErrorMessage(reason));}finally{setBusy(false);}}}>{mode==='reference'?t("删除引用"):t("删除整个标签")}</ActionButton></div></section></div>;
}

function TagDeleteTree({preview,mode,cascade,parent}:{preview:any;mode:'reference'|'tag';cascade:boolean;parent:string}){
 const nodes=[preview.tag,...preview.children],ids=new Set<string>(nodes.map((row:Tag)=>row.id)),exclusive=new Set<string>(preview.exclusiveChildren.map((row:Tag)=>row.id));
 const rows=tagOccurrences(nodes.map((row:Tag)=>({...row,parentIds:row.id===preview.tag.id?[]:tagParents(row).filter(id=>ids.has(id)),rootReference:row.id===preview.tag.id})));
 const parentRow=preview.parents.find((row:Tag)=>row.id===parent);
 return <div className="tag-delete-tree" role="tree" aria-label={t('本次操作的标签层级')}>{mode==='reference'&&<div className="tag-delete-parent">{parent==='__root__'?t('顶级标签'):parentRow?.path??parentRow?.name} → {tagLabel(preview.tag)} <small>{t('仅解除此关系')}</small></div>}{rows.map(row=>{const remove=mode==='tag'&&(row.id===preview.tag.id||cascade&&exclusive.has(row.id));return <div key={row.key} role="treeitem" aria-level={row.depth} className={remove?'will-delete':'will-keep'} style={{paddingLeft:12+(row.depth-1)*20}}><span aria-hidden="true">{row.depth>1?'└ ':''}</span><span>{tagLabel(row)}</span><small>{remove?t('将删除'):mode==='reference'?t('保留'):exclusive.has(row.id)?t('保留并上移'):t('保留 · 其他分支共享')}</small></div>;})}</div>;
}
