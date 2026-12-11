import {ActionButton} from './ActionControls';
import {t} from './i18n';
import type {TagSummary} from './tag-assignment-summary';

export function MediaTagAssignments({tags,selectedCount,busy,onRemove}:{tags:readonly TagSummary[];selectedCount:number;busy:boolean;onRemove:(key:string)=>unknown}){
 return <div className="dialog-tag-list">{tags.filter(tag=>!tag.coveredByDescendants).map(tag=><span className={tag.count===selectedCount?'dialog-tag common':'dialog-tag partial'} key={tag.key} title={tag.inherited?t('由子标签包含'):tag.path}>
  <span className="dialog-tag-name">#{tag.legacy?tag.name+t('（所有路径）'):tag.path}</span>
  {tag.inherited&&<small>{t('包含')}</small>}{selectedCount>1&&<small>{tag.count}/{selectedCount}</small>}
  <ActionButton disabled={tag.count!==selectedCount||busy} title={tag.count===selectedCount?t('移除所有选中媒体的该标签'):t('只有所有选中媒体共有的标签才能移除')} onClick={()=>onRemove(tag.key)}>×</ActionButton>
 </span>)}</div>;
}
