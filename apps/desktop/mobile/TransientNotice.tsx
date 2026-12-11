import React,{useEffect,useState} from 'react';
import {translator,type Language} from './i18n';
export function TransientNotice({message,language}:{message:string;language:Language}){
 const [closed,setClosed]=useState(false),t=translator(language);
 useEffect(()=>{setClosed(false);const timer=setTimeout(()=>setClosed(true),5000);return()=>clearTimeout(timer);},[message]);
 if(closed)return null;
 return <div className="viewer-notice" role="status" onPointerDown={event=>event.stopPropagation()} onDoubleClick={event=>event.stopPropagation()}><span>{t(message)}</span><button type="button" aria-label={t('关闭提示')} onClick={event=>{event.stopPropagation();setClosed(true);}}>×</button></div>;
}
