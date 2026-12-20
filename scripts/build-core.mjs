import {createRequire} from 'node:module';
import {cp,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),desktop=path.join(root,'apps/desktop'),require=createRequire(path.join(desktop,'package.json'));
const {build}=require('esbuild'),nodePaths=process.env.LUMINA_BUILD_NODE_PATH?process.env.LUMINA_BUILD_NODE_PATH.split(path.delimiter):[];
const base={bundle:true,platform:'node',format:'cjs',nodePaths};
await import('./build-dark-theme.mjs');
await import('./build-mobile.mjs');
await build({...base,entryPoints:[path.join(root,'apps/core-host/src/main.ts')],external:['better-sqlite3'],outfile:path.join(desktop,'dist/core-host.cjs')});
await build({bundle:true,platform:'node',format:'esm',nodePaths,entryPoints:[path.join(desktop,'src/login-records.ts')],outfile:path.join(desktop,'dist/login-records.js')});
await build({bundle:true,platform:'node',format:'esm',nodePaths,entryPoints:[path.join(desktop,'src/user4-diagnostics.ts')],outfile:path.join(desktop,'dist/user4-diagnostics.js')});
await build({bundle:true,platform:'node',format:'esm',nodePaths,entryPoints:[path.join(desktop,'src/core-host-error.ts')],outfile:path.join(desktop,'dist/core-host-error.js')});
await build({bundle:true,platform:'node',format:'esm',nodePaths,external:['electron'],entryPoints:[path.join(desktop,'src/window-tray.ts')],outfile:path.join(desktop,'dist/window-tray.js')});
await build({...base,entryPoints:[path.join(root,'packages/core/src/secure-kdf-worker.ts')],mainFields:['module','main'],outfile:path.join(desktop,'dist/secure-kdf-worker.cjs')});
await build({...base,entryPoints:[path.join(root,'apps/core-host/src/security-cli.ts')],external:['better-sqlite3'],outfile:path.join(desktop,'dist/security-cli.cjs')});
await build({...base,entryPoints:[path.join(desktop,'src/preload.ts')],external:['electron'],outfile:path.join(desktop,'dist/preload.cjs')});
await build({...base,entryPoints:[path.join(root,'packages/core/src/japanese-worker.ts')],outfile:path.join(desktop,'dist/japanese-worker.cjs')});
const coreRequire=createRequire(path.join(root,'packages/core/package.json')),dependency=path.dirname(coreRequire.resolve('kuromoji/package.json',{paths:[...nodePaths,path.join(root,'packages/core')]}));
await mkdir(path.join(desktop,'dist/japanese-dict'),{recursive:true});
await cp(path.join(dependency,'dict'),path.join(desktop,'dist/japanese-dict'),{recursive:true});
for(const name of ['LICENSE-2.0.txt','NOTICE.md'])await cp(path.join(dependency,name),path.join(desktop,'dist/japanese-dict',name));
const dependencyRequire=createRequire(path.join(dependency,'package.json'));
for(const [name,license] of [['async','LICENSE'],['doublearray','LICENSE.txt'],['lodash','LICENSE'],['zlibjs','LICENSE']]){
 const directory=path.dirname(dependencyRequire.resolve(`${name}/package.json`));
 await cp(path.join(directory,license),path.join(desktop,'dist/japanese-dict',`${name}-LICENSE.txt`));
}

await cp(path.join(root,'packages/core/src/data/LICENSE-hash-wasm.txt'),path.join(desktop,'dist/LICENSE-hash-wasm.txt'));

await cp(path.join(root,'packages/core/src/data/LICENSE-node-forge.txt'),path.join(desktop,'dist/LICENSE-node-forge.txt'));

// Keep decoder modules replaceable and lazy, separate from application bundles.
await build({...base,entryPoints:[path.join(root,'packages/core/src/advanced-image-worker.ts')],external:['sharp'],outfile:path.join(desktop,'dist/advanced-image-worker.cjs')});
const imageDeps=process.env.LUMINA_IMAGE_DEPENDENCIES;
for(const [name,files] of [['raw',[['libraw-wasm/dist/libraw.js','libraw.mjs'],['libraw-wasm/dist/libraw.wasm','libraw.wasm']]],['heif',[['libheif-js/libheif-wasm/libheif.js','libheif.cjs'],['libheif-js/libheif-wasm/libheif.wasm','libheif.wasm'],['libheif-js/libheif-wasm/LICENSE','LICENSE']]]]){
 const destination=path.join(desktop,'dist/image-decoders',name);await mkdir(destination,{recursive:true});for(const [source,target] of files)await cp(imageDeps?path.join(imageDeps,source):coreRequire.resolve(source),path.join(destination,target));
}
await cp(path.join(root,'packages/core/src/data/image-decoder-notices'),path.join(desktop,'dist/image-decoders/notices'),{recursive:true});
