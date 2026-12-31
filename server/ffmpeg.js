import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, dirname, join } from 'node:path';
import { dataDir } from './config.js';

const execute = promisify(execFile);
export function mediaComponent(id) {
  return Buffer.from(id.replaceAll('-', ''), 'hex').toString('base64url');
}

export const ownerDir = (ownerId) => join(dataDir, 'media', mediaComponent(ownerId));
export const projectDir = (ownerId, projectId) => join(ownerDir(ownerId), mediaComponent(projectId));
export const sourcePath = (dir, asset) => join(dir, mediaComponent(asset.id) + asset.ext);

export async function videoTool(args, options = {}) {
  const { stdout } = await execute(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-filter_threads', '2', '-filter_complex_threads', '2', '-y', ...args
  ], { windowsHide: true, timeout: 270000, maxBuffer: 1024 * 1024, ...options });
  return stdout;
}

export async function probe(path) {
  const { stdout } = await execute(process.env.FFPROBE_PATH || 'ffprobe', [
    '-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_streams', '-show_format', '-of', 'json', '-i', './' + basename(path)
  ], { windowsHide: true, timeout: 12000, cwd: dirname(path) });
  return JSON.parse(stdout);
}

export async function inspectVisual(path, middle) {
  const frame = await videoTool([
    '-ss', String(middle), '-protocol_whitelist', 'file,pipe', '-i', './' + basename(path),
    '-map', '0:v:0', '-vf', 'scale=64:64,format=gray', '-frames:v', '1', '-f', 'rawvideo', 'pipe:1'
  ], { encoding: 'buffer', timeout: 15000, cwd: dirname(path) });
  if (frame.length < 4096) throw new Error('Не удалось прочитать кадр.');
  let total = 0;
  let edges = 0;
  let square = 0;
  for (let y = 1; y < 63; y++) {
    for (let x = 1; x < 63; x++) {
      const i = y * 64 + x;
      total += frame[i];
      const edge = frame[i - 1] + frame[i + 1] + frame[i - 64] + frame[i + 64] - 4 * frame[i];
      edges += edge;
      square += edge * edge;
    }
  }
  const count = 62 * 62;
  return { dark: total / count < 52, blurry: square / count - (edges / count) ** 2 < 27 };
}
