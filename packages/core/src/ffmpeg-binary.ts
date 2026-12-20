import {existsSync} from 'node:fs';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export function ffmpegBinary(){
  const ffmpegPath=ffmpegStatic as unknown as string|null;
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates: string[] = [];
  if (process.env.LUMINA_FFMPEG_PATH) candidates.push(process.env.LUMINA_FFMPEG_PATH);
  if (resourcesPath) candidates.push(path.join(resourcesPath, 'app.asar.unpacked', 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'));
  if (ffmpegPath) candidates.push(ffmpegPath);
  const binary = candidates.find((candidate) => existsSync(candidate));
  if (!binary) throw new Error('ffmpeg binary is unavailable');
  return binary;
}
