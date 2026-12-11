import {queryRevision,type LuminaDatabase} from '@lumina/storage';
import type {LibraryChange} from '@lumina/contracts';
// Notifications are also used for job progress. Avoid treating each task write
// or cache bookkeeping update as a change to media, tags and album contents.
export function createLibraryChangeReader(db:LuminaDatabase){
 let previous:{content:number;preferences:string;results:string}|undefined;
 const preferences=db.prepare(`SELECT key,value_json FROM settings WHERE key IN(
 'organization','recent-tags','tag-search-order','media-import','media-cache-directory','cache-setup-confirmed',
 'task-history-policy','backup-last') ORDER BY key`);
 const results=db.prepare("SELECT id,status,processed,total FROM tasks WHERE kind IN('duplicates','similar','geo') AND status IN('running','queued','paused') ORDER BY id");
 return ():LibraryChange=>{
  const current={content:queryRevision(db),preferences:JSON.stringify(preferences.all()),results:JSON.stringify(results.all())};
  const change={contentChanged:!previous||current.content!==previous.content,preferencesChanged:!previous||current.preferences!==previous.preferences,resultsChanged:!previous||current.results!==previous.results};previous=current;return change;
 };
}
