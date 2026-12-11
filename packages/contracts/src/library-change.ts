export type LibraryChange={contentChanged:boolean;preferencesChanged:boolean;resultsChanged:boolean};
// Older hosts and unknown event payloads conservatively refresh everything.
export function libraryChange(value:unknown):LibraryChange|undefined{
 if(!value||typeof value!=='object')return undefined;
 const change=value as Partial<LibraryChange>;
 return typeof change.contentChanged==='boolean'&&typeof change.preferencesChanged==='boolean'?{contentChanged:change.contentChanged,preferencesChanged:change.preferencesChanged,resultsChanged:change.resultsChanged!==false}:undefined;
}
export const libraryContentChanged=(change?:LibraryChange)=>change?.contentChanged!==false;
export const libraryViewChanged=(change?:LibraryChange)=>!change||change.contentChanged||change.preferencesChanged;
