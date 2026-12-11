import type {LuminaDatabase} from './index.js';

// Generated columns/indexes are evaluated by quick_check and by media writes,
// including on backup and account connections that do not run migrations.
export function registerMediaFunctions(db:LuminaDatabase){
 db.function('lumina_stem',{deterministic:true},value=>{
  const text=String(value??'').replaceAll('\\','/').split('/').pop()??'',at=text.lastIndexOf('.');
  return (at>0?text.slice(0,at):text).toLocaleLowerCase();
 });
}
