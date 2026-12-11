import {it,expect} from 'vitest';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {readCloseBehavior,saveCloseBehavior} from '../apps/desktop/src/window-preferences';
it('asks initially, persists an explicit choice and permits switching back to asking',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'lumina-window-')),file=path.join(root,'window-preferences.json');
 try{expect(readCloseBehavior(file)).toBe('ask');for(const choice of ['tray','quit','ask']){saveCloseBehavior(file,choice);expect(readCloseBehavior(file)).toBe(choice);}expect(()=>saveCloseBehavior(file,'invalid')).toThrow('无效');expect(JSON.parse(await readFile(file,'utf8'))).toEqual({closeBehavior:'ask'});await writeFile(file,'invalid');expect(readCloseBehavior(file)).toBe('ask');}finally{await rm(root,{recursive:true,force:true});}
});
