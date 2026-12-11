import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),temp=path.resolve(process.env.LUMINA_TEST_TEMP||path.join(root,'tmp/t')),evidence=path.resolve(process.env.LUMINA_M3_EVIDENCE||path.join(root,'build-staging/m3-checks'));
await mkdir(temp,{recursive:true});await mkdir(evidence,{recursive:true});
const commands=[['types',['node_modules/typescript/bin/tsc','-b','--pretty','false']],['renderer',['node_modules/typescript/bin/tsc','--noEmit','--jsx','react-jsx','--module','ESNext','--moduleResolution','Bundler','--target','ES2022','--lib','ES2022,DOM','--strict','--esModuleInterop','--skipLibCheck','apps/desktop/renderer/src/main.tsx','apps/desktop/src/electron.d.ts']],['tests',['node_modules/vitest/vitest.mjs','run','--maxWorkers=4','--minWorkers=1','--testTimeout=15000']]];
const results=await Promise.allSettled(commands.map(([name,args])=>new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,args,{cwd:root,env:{...process.env,TEMP:temp,TMP:temp},windowsHide:true});let output='';child.stdout.on('data',data=>{output+=data;});child.stderr.on('data',data=>{output+=data;});child.on('error',reject);child.on('close',async code=>{await writeFile(path.join(evidence,name+'.log'),output);console.log(`${name}: ${code===0?'PASS':'FAIL'} (${code})`);resolve({name,code,log:path.join(evidence,name+'.log')});});
})));
await writeFile(path.join(evidence,'checks.json'),JSON.stringify({version:JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version,localOnly:true,results},null,2));
if(results.some(result=>result.status!=='fulfilled'||result.value.code!==0))process.exitCode=1;
