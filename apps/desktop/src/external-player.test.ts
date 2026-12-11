import {it,expect,vi} from 'vitest';
import {EventEmitter} from 'node:events';
import {launchExternalPlayer} from './external-player.js';
it('passes the media as one literal argument without a shell and handles startup failure',async()=>{
 const child=Object.assign(new EventEmitter(),{unref:vi.fn()}),spawn=vi.fn(()=>child),file='D:/photos/a & $(example) video.mp4',exe='D:/players/player.exe';
 const opening=launchExternalPlayer(exe,file,spawn as any);child.emit('spawn');await opening;expect(spawn).toHaveBeenCalledWith(exe,[file],expect.objectContaining({shell:false,stdio:'ignore',windowsHide:true}));expect(child.unref).toHaveBeenCalledOnce();
 const failed=launchExternalPlayer(exe,file,spawn as any);child.emit('error',Error('raw OS error'));await expect(failed).rejects.toThrow('无法启动所选播放器');
});
