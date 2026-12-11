import {createContext,forwardRef,isValidElement,useContext,useEffect,useRef,useState,type ReactNode,type ButtonHTMLAttributes,type FormHTMLAttributes} from 'react';
import {createActionLock} from './action-lock';
import {userErrorMessage} from './user-error';
import {allowed,useSecurity} from './security-state';
import {sourceMessage,t} from './i18n';
import type {Capability} from '@lumina/contracts';
const FormBusyContext=createContext(false);
const permissions:Record<string,'admin'|Capability>={'导入':'admin','更新足迹':'admin','+新建文件夹':'admin','编辑文件夹':'admin','从此相册移出':'editAlbums','加入排除项':'admin','添加图库目录':'admin','＋ 添加目录':'admin','常规':'admin','主题':'admin','隐藏内容':'manageHiddenMedia','回收站':'admin','重复检测':'admin','新建智能相册':'admin','+新建智能相册':'admin','编辑相册':'admin','删除相册':'admin','新建标签':'admin','编辑属性':'admin','标签属性':'admin','隐藏':'manageHiddenMedia','取消隐藏':'manageHiddenMedia','管理隐藏标签':'manageHiddenTags','管理隐藏图库':'manageHiddenMedia','打开隐藏图库':'manageHiddenMedia','管理隐藏目录':'manageHiddenDirectories','在资源管理器中打开':'export','打开原文件':'export','复制文件':'copy','复制图片':'copy','导出视频':'export','导出原图':'export','复制':'copy','复制原件':'copy','导出':'export','导出相册':'export','删除':'deleteMedia','编辑标签':'editTags','加入相册':'editAlbums','从相册移出':'editAlbums','设置为封面':'editAlbums'};
function permissionFrom(node:ReactNode):'admin'|Capability|undefined{
 if(typeof node==='string'){const source=sourceMessage(node).trim();return permissions[source]??permissions[source.replace(/^[＋+]\s*/u,'').replace(/[.…]+$/u,'')];}
 if(Array.isArray(node)){for(const child of node){const value=permissionFrom(child);if(value)return value;}}
 else if(isValidElement<{children?:ReactNode}>(node))return permissionFrom(node.props.children);
 return undefined;
}
function useActionLock(){
 const [busy,setBusy]=useState(false),mounted=useRef(true);
 const [lock]=useState(()=>createActionLock(value=>{if(mounted.current)setBusy(value);}));
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 function run(action:()=>unknown){try{const result=lock.run(action);if(result && typeof (result as Promise<unknown>).catch==='function')void (result as Promise<unknown>).catch(error=>window.dispatchEvent(new CustomEvent('lumina-action-error',{detail:userErrorMessage(error)})));}catch(error){window.dispatchEvent(new CustomEvent('lumina-action-error',{detail:userErrorMessage(error)}));}}
 return {busy,locked:()=>lock.busy,run};
}
export const ActionButton=forwardRef<HTMLButtonElement,ButtonHTMLAttributes<HTMLButtonElement>&{permission?:'admin'|Capability}>(function ActionButton({onClick,disabled,permission,...props},ref){
 const action=useActionLock(),formBusy=useContext(FormBusyContext);useSecurity();const needed=permission??permissionFrom(props.children)??permissionFrom(String(props['aria-label']??props.title??'')),denied=Boolean(needed&&(!allowed(needed)||(needed==='copy'||needed==='export')&&(!allowed('download')||!allowed('export'))));
 if(denied)return null;
 return <button {...props} ref={ref} title={denied?t('当前账号没有此操作权限'):props.title} data-action-guard="button" disabled={disabled || action.busy||formBusy||denied} aria-busy={action.busy || props['aria-busy']} onClick={event=>{if(disabled ||formBusy||denied|| action.locked()){event.preventDefault();event.stopPropagation();return;}action.run(()=>onClick?.(event));}}/>;
});
export const ActionForm=forwardRef<HTMLFormElement,FormHTMLAttributes<HTMLFormElement>>(function ActionForm({onSubmit,...props},ref){
 const action=useActionLock();
 return <FormBusyContext.Provider value={action.busy}><form {...props} ref={ref} data-action-guard="form" aria-busy={action.busy || props['aria-busy']} onSubmit={event=>{if(!onSubmit)return;event.preventDefault();if(action.locked()){event.stopPropagation();return;}action.run(()=>onSubmit(event));}}/></FormBusyContext.Provider>;
});
