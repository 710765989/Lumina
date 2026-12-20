import type {LuminaDatabase} from '@lumina/storage';

export const taskQueueLimit=3;
export function taskQueueCount(db:LuminaDatabase,except=''){
  return (db.prepare(`SELECT COUNT(*) AS count FROM tasks t WHERE t.id<>?
    AND t.status IN('running','queued') AND t.kind NOT IN('thumbnail','video-preview','share-preview')
    AND COALESCE(json_extract(t.payload_json,'$.options.syncOnly'),0)=0
    AND COALESCE(json_extract(t.payload_json,'$.incremental'),0)=0
    AND NOT(t.kind='scan' AND EXISTS(SELECT 1 FROM tasks parent WHERE parent.kind='directory-rules' AND t.id=parent.id||'-scan'))`).get(except) as {count:number}).count;
}
export function assertTaskCapacity(db:LuminaDatabase,except=''){
  if(taskQueueCount(db,except)>=taskQueueLimit)throw new Error('后台任务队列已满，最多排队 3 个任务');
}
