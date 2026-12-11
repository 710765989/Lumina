import type {LuminaDatabase} from '@lumina/storage';
export type VaultJob={id:string;action:string;items:string;options:string;position:number;state:string};
export class VaultJobs{
 constructor(private db:LuminaDatabase){}
 private sources(job:VaultJob):string[]{const options=JSON.parse(job.options);return job.action==='import'?JSON.parse(job.items):options.sourceMediaIds??(this.db.prepare('SELECT source_media_id AS id FROM vault_items WHERE id IN(SELECT value FROM json_each(?))').all(job.items) as {id:string}[]).map(row=>row.id);}
 superseded(id:string){return Boolean((this.db.prepare("SELECT json_extract(payload_json,'$.info.superseded') AS value FROM tasks WHERE id=?").get(id) as {value:number}|undefined)?.value);}
 supersede(id:string,reason='已由后续保险库操作替代，不能恢复此任务。'){
  this.db.transaction(()=>{this.db.prepare("UPDATE vault_jobs SET state='cancelled',error=? WHERE id=? AND state<>'completed'").run(reason,id);this.db.prepare("UPDATE tasks SET status='cancelled',error_message=?,payload_json=json_set(COALESCE(payload_json,'{}'),'$.info.superseded',json('true'),'$.info.phase','','$.info.currentPercent',0),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status<>'completed'").run(reason,id);})();
 }
 opposite(action:string,sourceIds:string[],all=false){const sources=new Set(sourceIds);for(const job of this.db.prepare("SELECT * FROM vault_jobs WHERE action<>? AND state<>'completed'").all(action) as VaultJob[])if(!this.superseded(job.id)&&(all||this.sources(job).some(id=>sources.has(id))))this.supersede(job.id);}
 supersedeGroup(groupId:string){for(const job of this.db.prepare("SELECT id FROM vault_jobs WHERE action='import' AND state<>'completed' AND json_extract(options,'$.albumGroup')=?").all(groupId) as {id:string}[])this.supersede(job.id);}
 reconcile(){for(const job of this.db.prepare("SELECT * FROM vault_jobs WHERE state NOT IN('completed','running','queued')").all() as VaultJob[]){if(this.superseded(job.id))continue;const ids=JSON.parse(job.items) as string[];
   const stale=job.action==='import'?ids.slice(0,job.position).some(id=>!this.db.prepare('SELECT 1 FROM vault_items WHERE source_media_id=?').get(id)&&this.db.prepare('SELECT 1 FROM media WHERE id=?').get(id)):ids.slice(job.position).some(id=>!this.db.prepare('SELECT 1 FROM vault_items WHERE id=?').get(id));
   if(stale)this.supersede(job.id);
  }}
 assertResume(job:VaultJob){this.reconcile();if(this.superseded(job.id))throw new Error('已由后续保险库操作替代，不能恢复此任务。');}
}
