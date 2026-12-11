import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
export type CoreProcessStamp={identity:string;startedAtMs?:number};
/** PID existence alone is insufficient: Windows quickly reuses exited PIDs. */
export function coreProcessStamps(ids:number[]):Map<number,CoreProcessStamp>{
 const requested=[...new Set(ids)].filter(id=>Number.isSafeInteger(id)&&id>0),result=new Map<number,CoreProcessStamp>();
 if(!requested.length)return result;
 if(process.platform==='win32'){
  const script=`$ErrorActionPreference='Stop';$rows=@();foreach($idValue in @(${requested.join(',')})){try{$p=Get-Process -Id $idValue -ErrorAction Stop;$started=$p.StartTime.ToUniversalTime();$rows+=@{pid=$idValue;identity=$started.Ticks.ToString([Globalization.CultureInfo]::InvariantCulture);startedAtMs=([DateTimeOffset]$started).ToUnixTimeMilliseconds()}}catch{}};ConvertTo-Json -InputObject @($rows) -Compress`;
  try{const rows=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{encoding:'utf8',windowsHide:true,timeout:4000,maxBuffer:16384,stdio:['ignore','pipe','ignore']}));for(const row of rows)if(requested.includes(row.pid)&&typeof row.identity==='string'&&/^\d+$/u.test(row.identity)&&Number.isFinite(row.startedAtMs))result.set(row.pid,{identity:'windows:'+row.identity,startedAtMs:row.startedAtMs});}catch{/* Unknown identity must never justify deleting a live lock. */}
 }else if(process.platform==='linux'){
  for(const id of requested)try{const raw=readFileSync(`/proc/${id}/stat`,'utf8'),fields=raw.slice(raw.lastIndexOf(')')+2).split(' '),boot=readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim();result.set(id,{identity:`linux:${boot}:${fields[19]}`});}catch{}
 }
 return result;
}
