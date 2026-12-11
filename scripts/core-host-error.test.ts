import {expect,it} from 'vitest';
import {coreHostError} from '../apps/desktop/src/core-host-error';
it('preserves the concrete Chinese startup cause and strips wrappers',()=>{
 expect(coreHostError('Error: 图库正在被其他 Lumina 进程使用，请先关闭另一个 Lumina 窗口后重试。\n')).toBe('图库正在被其他 Lumina 进程使用，请先关闭另一个 Lumina 窗口后重试。');
});
it('uses a readable Chinese fallback without exposing English IPC errors',()=>{
 expect(coreHostError('')).toBe('后台服务已中断，请重新启动软件后重试。');expect(coreHostError('Error: Cannot find module x')).not.toContain('Error');
});
