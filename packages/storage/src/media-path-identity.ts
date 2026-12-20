import path from 'node:path';
/** Windows path spellings are aliases, but Unicode normalization and distinct
 * filenames/hard links must not be treated as copies of one indexed path. */
export function indexedPathKey(file:string,windows=process.platform==='win32'){
 if(!windows)return path.normalize(file);
 const plain=file.replace(/^\\\\\?\\UNC\\/iu,'\\\\').replace(/^\\\\\?\\/u,'');
 return path.win32.normalize(plain).toLowerCase();
}
