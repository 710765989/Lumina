import {afterEach,expect,it,vi} from 'vitest';
import {backgroundTaskProgress} from '../apps/desktop/renderer/src/background-task-progress';
import {setLanguage} from '../apps/desktop/renderer/src/i18n';
vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{}});
afterEach(()=>setLanguage('zh-CN'));
const task={id:'private-task',kind:'vault',total:2,processed:1,active:true,status:'running',options:{action:'import'},info:{phase:'校验加密副本',currentPercent:75},counts:{}};
it('shows vault direction, item progress and current phase without filename or byte counts',()=>{
 const notice=backgroundTaskProgress({...task,filename:'secret.jpg',sizeBytes:9999},'vault');expect(notice.status).toBe('running');expect(notice.text).toContain('移入保险库');expect(notice.text).toContain('1/2');expect(notice.text).toContain('校验加密副本 75%');expect(notice.text).not.toMatch(/secret|9999|MB/);
});
it('uses processed counts for vault results without per-file job_items rows',()=>{
 expect(backgroundTaskProgress({...task,status:'completed',active:false,processed:2},'vault')).toMatchObject({status:'success',text:'移入保险库成功 · 2 项'});
 expect(backgroundTaskProgress({...task,status:'failed',active:false,error:'还原位置已存在同名文件，请选择其他目录',options:{action:'restore'}},'vault')).toMatchObject({status:'error'});const failure=backgroundTaskProgress({...task,status:'failed',active:false},'vault');expect(failure.text).toContain('未完成');expect(failure.text).toContain('1/2');expect(failure.text).not.toContain('0 项失败');
});
it('keeps paused, safely stopping and terminal states distinct and does not round unfinished work to 100%',()=>{
 expect(backgroundTaskProgress({...task,status:'paused'},'vault').status).toBe('paused');expect(backgroundTaskProgress({...task,status:'cancelled'},'vault').status).toBe('running');expect(backgroundTaskProgress({...task,status:'cancelled',active:false},'vault').status).toBe('cancelled');expect(backgroundTaskProgress({...task,total:10000,processed:9999,info:{}},'vault').text).toContain('99%');
});
it('localizes vault progress in English and Japanese',()=>{
 for(const language of ['en','ja'] as const){setLanguage(language);const notice=backgroundTaskProgress(task,'vault');expect(notice.text).not.toContain('移入保险库');expect(notice.text).not.toContain('校验加密副本');expect(notice.text).toContain('1/2');}
});
