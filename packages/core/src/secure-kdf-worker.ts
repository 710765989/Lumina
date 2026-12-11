import {parentPort,workerData} from 'node:worker_threads';
import {argon2id} from 'hash-wasm';
async function main(){try{const key=await argon2id({password:workerData.password,salt:Buffer.from(workerData.salt,'base64'),parallelism:1,iterations:3,memorySize:65536,hashLength:32,outputType:'binary'});parentPort!.postMessage({key:Buffer.from(key).toString('base64')});key.fill(0);workerData.password='';}catch{parentPort!.postMessage({error:true});}
}
void main();
