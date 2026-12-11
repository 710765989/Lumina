import {t} from './i18n';
import {ActionButton} from './ActionControls';
export function SearchChip({label,value,onRemove,onToggleScope,exact}:{label:string;value:string;onRemove:()=>void;onToggleScope?:()=>void;exact?:boolean}){
 return <span className="search-chip" title={t(label)}><span className="search-chip-text">{t(label)}</span><>{onToggleScope&&<ActionButton title={exact?t("仅当前标签，点击包含子标签"):t("包含子标签，点击仅当前标签")} aria-label={t("切换标签搜索范围")} onClick={event=>{event.stopPropagation();onToggleScope();}}>{exact?"=":"↳"}</ActionButton>}</><ActionButton aria-label={t("删除搜索条件 {0}", [value])} onClick={event=>{event.stopPropagation();onRemove();}}>×</ActionButton></span>;
}
