// A recovery read also derives a key. Serialize GUI recovery work so audit
// pagination cannot race a password reset or repeat expensive derivations.
let tail:Promise<void>=Promise.resolve();
export function queueRecovery<T>(work:()=>Promise<T>,current:()=>boolean=()=>true):Promise<T|undefined>{
 const task=tail.then(()=>current()?work():undefined);tail=task.then(()=>{},()=>{});return task;
}
export function recoveryCommand(input:any,current?:()=>boolean):Promise<any>{
 return String(input.type).startsWith('recovery.')||input.type==='audit.export'&&input.recoveryCode?queueRecovery(()=>window.lumina.command(input),current):window.lumina.command(input);
}
