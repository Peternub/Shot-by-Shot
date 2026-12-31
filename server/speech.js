import { basename, dirname } from 'node:path';
import { videoTool } from './ffmpeg.js';
import { speechText } from './models.js';

export async function transcriptFor(source, signal) {
  const audio = await videoTool([
    '-protocol_whitelist', 'file,pipe', '-i', './' + basename(source), '-t', '120', '-vn',
    '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '24k', '-f', 'mp3', 'pipe:1'
  ], { encoding: 'buffer', cwd: dirname(source), signal });
  return speechText(new Blob([audio], { type: 'audio/mpeg' }), 'voice.mp3', signal);
}

const tokens = (text) => text.toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\d]+/gu) ?? [];

export function matchLine(text, transcript) {
  const phrase = tokens(text);
  if (!phrase.length || !transcript?.text) return null;
  const full = (' ' + tokens(transcript.text).join(' ') + ' ').includes(' ' + phrase.join(' ') + ' ');
  const words = transcript.words ?? [];
  const index = words.findIndex((word, position) => phrase.every((part, offset) =>
    tokens(words[position + offset]?.word ?? '')[0] === part));
  if (index < 0) return { full };
  return { full: true, start: words[index].start, end: words[index + phrase.length - 1].end };
}
