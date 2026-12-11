// Let Chromium handle selected text and editable controls before media shortcuts.
export function nativeTextCopy(event:KeyboardEvent){
 const target=event.target;
 if(target instanceof HTMLElement&&(target.isContentEditable||target.closest('input,textarea,select')))return true;
 const selection=window.getSelection();
 return Boolean(selection&&!selection.isCollapsed&&selection.toString().length);
}
