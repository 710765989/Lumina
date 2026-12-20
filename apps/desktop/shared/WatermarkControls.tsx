import React from 'react';
import type {Watermark} from '@lumina/contracts';
export const defaultWatermark:Watermark={text:'Lumina',position:'bottom-right',opacity:.55,scale:.045};
type Translate=(key:string)=>string;
export function WatermarkControls({value,onChange,preview,t,disabled=false}:{value:Watermark|undefined;onChange:(value:Watermark|undefined)=>void;preview?:React.ReactNode;t:Translate;disabled?:boolean}){
 const watermark=value??defaultWatermark,set=(patch:Partial<Watermark>)=>onChange({...watermark,...patch});
 return <div className="watermark-controls"><label className="watermark-check"><input type="checkbox" checked={Boolean(value)} disabled={disabled} onChange={event=>onChange(event.target.checked?watermark:undefined)}/><span>{t('添加文字水印')}</span></label>{value&&<>
  <label>{t('水印文字')}<input value={value.text} maxLength={80} required disabled={disabled} onChange={event=>set({text:event.target.value})}/></label>
  <div className="watermark-options"><label>{t('水印位置')}<select aria-label={t('水印位置')} value={value.position} disabled={disabled} onChange={event=>set({position:event.target.value as Watermark['position']})}>{(['bottom-right','bottom-left','top-right','top-left','center'] as const).map((position,index)=><option value={position} key={position}>{t(['右下角','左下角','右上角','左上角','居中'][index]!)}</option>)}</select></label>
  <label>{t('水印透明度')}<select aria-label={t('水印透明度')} value={value.opacity} disabled={disabled} onChange={event=>set({opacity:Number(event.target.value)})}>{[.25,.4,.55,.7,1].map(opacity=><option key={opacity} value={opacity}>{Math.round(opacity*100)}%</option>)}</select></label>
  <label>{t('水印大小')}<select aria-label={t('水印大小')} value={value.scale} disabled={disabled} onChange={event=>set({scale:Number(event.target.value)})}>{[.03,.045,.065,.09].map((size,index)=><option value={size} key={size}>{t(['小','标准','大','特大'][index]!)}</option>)}</select></label></div>
  <div className="watermark-sample" aria-label={t('水印位置预览')} style={{'--watermark-opacity':value.opacity,'--watermark-font':`${value.scale*100}cqh`} as React.CSSProperties}>{preview}<span className={'watermark-sample-text position-'+value.position}>{value.text||'Lumina'}</span></div>
  <small>{t('水印写入副本：图片最长边4096像素，视频最长边1920像素；使用 JPEG／PNG 或 MP4，不修改原文件。')}</small>
 </>}</div>;
}
