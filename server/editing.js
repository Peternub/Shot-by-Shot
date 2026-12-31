import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { Router } from 'express';
import { db, updateWorkspace, workspace } from './db.js';
import { fail, find } from './business.js';
import { mediaComponent, projectDir, sourcePath, videoTool } from './ffmpeg.js';
import { modelAvailable } from './models.js';
import { transcriptFor, matchLine } from './speech.js';
import { plans } from '../shared/domain.js';

export const editing = Router();
const retainedMs = 7 * 86400000;
const encoding = ['-preset', 'veryfast', '-crf', '22', '-threads', '3'];
const controllers = new Map();
let busy = false;

export function stopRender(ownerId, projectId) {
  for (const [key, controller] of controllers) {
    if (key === ownerId + ':' + projectId || (!projectId && key.startsWith(ownerId + ':'))) controller.abort();
  }
}

function validateTimeline(project) {
  if (!project.scenes.length || project.duration < 1 || project.duration > 60) fail('Сначала подготовьте сценарий до 60 секунд.');
  return project.scenes.map((scene, index) => {
    const number = 'Сцена ' + (index + 1) + ' «' + scene.title + '»';
    const choices = project.assets.filter((asset) =>
      asset.sceneId === scene.id && asset.kind !== 'audio' && asset.status === 'ready' &&
      (asset.duration == null || asset.duration >= scene.duration + scene.start - 0.12));
    const selected = choices.find((asset) => asset.id === scene.assetId);
    const audio = project.assets.find((asset) => asset.id === scene.audioId && asset.status === 'ready');
    const order = choices
      .filter((asset) => audio || !scene.speech || asset.hasAudio)
      .sort((a, b) => score(b, scene) - score(a, scene));
    const asset = selected ?? order[0];
    if (!asset) fail(number + ': загрузите подходящий файл длительностью от ' + (scene.duration + scene.start) + ' с.');
    if (scene.speech && !asset.hasAudio && !audio) fail(number + ': загрузите отдельную озвучку или дубль со звуком.');
    const alternatives = scene.preferredTake ? [] : order.filter((row) => row.id !== asset.id);
    return prepareScene({ ...scene, asset, audio: audio ?? null, alternatives });
  });
}

function prepareScene(scene) {
  const { asset, audio } = scene;
  const matched = scene.speech ? matchLine(scene.line, (audio ?? asset).transcript) : null;
  const start = alignedStart(scene.start, asset.duration, scene.duration, audio ? null : matched, scene.autoSpeech);
  const audioStart = audio ? alignedStart(0, audio.duration, scene.duration, matched, scene.autoSpeech) : 0;
  const warnings = [];
  if (asset.dark) warnings.push('Тёмный кадр');
  if (asset.blurry) warnings.push('Возможное размытие');
  if (scene.speech && !matched?.full) warnings.push('Проверьте начало и полноту реплики');
  if (audio && audio.duration < scene.duration - 0.1) warnings.push('Озвучка короче сцены');
  return { ...scene, manualStart: scene.manualStart ?? scene.start, start, audioStart, warnings };
}

function alignedStart(start, length, duration, matched, automatic = true) {
  if (!automatic || start > 0 || !Number.isFinite(matched?.start) || length - matched.start < duration - 0.12) return start;
  return Math.max(0, matched.start - 0.14);
}

function score(asset, scene) {
  const match = matchLine(scene.line, asset.transcript)?.full;
  return (match ? 6 : 0) + (asset.hasAudio ? 2 : 0) - (asset.dark ? 1 : 0) - (asset.blurry ? 1 : 0);
}

async function prepareSpeech(scene, dir, permitted, signal) {
  if (!scene.speech || scene.autoSpeech === false || !permitted || !modelAvailable) return scene;
  const fill = async (asset) => {
    if (!asset.hasAudio || asset.transcript?.text || signal.aborted) return asset;
    try {
      return { ...asset, transcript: await transcriptFor(sourcePath(dir, asset), signal) };
    } catch {
      return asset;
    }
  };
  if (scene.audio) return prepareScene({ ...scene, start: scene.manualStart ?? scene.start, audio: await fill(scene.audio) });
  const primary = await fill(scene.asset);
  let selected = primary;
  if (!matchLine(scene.line, primary.transcript)?.full) {
    for (const alternate of (scene.alternatives ?? []).slice(0, 2)) {
      const candidate = await fill(alternate);
      if (score(candidate, scene) > score(selected, scene)) selected = candidate;
      if (matchLine(scene.line, selected.transcript)?.full) break;
    }
  }
  return prepareScene({ ...scene, start: scene.manualStart ?? scene.start, asset: selected });
}

function verifyExportQuota(state) {
  const pending = state.projects.filter((row) =>
    ['queued', 'running'].includes(row.job?.status) && !row.job.previewOnly).length;
  const quota = Number(process.env.PILOT_EXPORT_LIMIT ?? plans[0].exports);
  if (state.exportsUsed + pending >= quota) fail('Пробный монтаж использован. Готовые файлы доступны для скачивания.', 409);
}

editing.post('/:project/render', (req, res) => {
  const response = updateWorkspace(req.owner.id, (state) => {
    const project = find(state.projects, req.params.project, 'Видео');
    if (['queued', 'running'].includes(project.job?.status)) return state;
    const scenes = validateTimeline(project);
    const settings = {
      scenes, aiConsent: state.profile?.aiConsent === true, style: project.style, titleStyle: project.titleStyle, title: project.topic,
      caption: project.caption, coverAt: project.coverAt ?? 0,
      music: project.assets.find((row) => row.id === project.musicId && row.status === 'ready') ?? null
    };
    const hash = createHash('sha256').update(JSON.stringify(settings)).digest('hex');
    const version = project.exports.find((row) => row.hash === hash);
    if (version) return state;
    const previewOnly = req.body?.preview === true;
    if (project.preview?.hash === hash && previewOnly) return state;
    verifyExportQuota(state);
    const previous = project.job?.status === 'failed' && project.job.hash === hash ? project.job : null;
    project.job = {
      id: previous?.id ?? randomUUID(), hash, settings, previewOnly, status: 'queued',
      prepared: previous?.prepared ?? {}, progress: previous?.progress ?? 0, queuedAt: Date.now(), attempts: previous?.attempts ?? 0
    };
    project.status = 'edit';
    return state;
  });
  res.status(202).json(response);
  void work();
});

editing.post('/:project/confirm-export/:id', (req, res) => {
  res.json(updateWorkspace(req.owner.id, (state) => {
    const project = find(state.projects, req.params.project, 'Видео');
    if (project.exports.some((entry) => entry.id === req.params.id)) return state;
    if (['queued', 'running'].includes(project.job?.status)) fail('Дождитесь окончания монтажа.', 409);
    const version = project.preview;
    if (!version || version.id !== req.params.id) fail('Предпросмотр недоступен.', 404);
    verifyExportQuota(state);
    project.exports.push({ ...version, createdAt: new Date().toISOString() });
    project.preview = null;
    project.status = 'ready';
    state.exportsUsed++;
    return state;
  }));
});

function stamp(seconds, ass = false) {
  const units = ass ? 100 : 1000;
  const value = Math.round(seconds * units);
  const hh = String(Math.floor(value / (3600 * units))).padStart(ass ? 1 : 2, '0');
  const mm = String(Math.floor(value / (60 * units)) % 60).padStart(2, '0');
  const ss = String(Math.floor(value / units) % 60).padStart(2, '0');
  return hh + ':' + mm + ':' + ss + (ass ? '.' : ',') + String(value % units).padStart(ass ? 2 : 3, '0');
}

function captions(text, duration, transcript = [], offset = 0) {
  const lines = [];
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const previous = lines.at(-1);
    if (previous && previous.length + word.length + 1 <= 27) lines[lines.length - 1] += ' ' + word;
    else lines.push(word.slice(0, 27));
  }
  const fragments = [];
  for (let index = 0; index < lines.length; index += 2) fragments.push(lines.slice(index, index + 2));
  const usable = transcript.filter((word) => word.end > offset && word.start < offset + duration);
  const start = usable.length ? Math.max(0, usable[0].start - offset) : 0;
  const end = usable.length ? Math.min(duration, usable.at(-1).end - offset + 0.3) : duration;
  return fragments.map((pair, index) => ({
    lines: pair, start: start + (end - start) * index / fragments.length,
    end: start + (end - start) * (index + 1) / fragments.length
  }));
}

function assFile(cues, theme) {
  const light = theme === 'light';
  const face = light ? '&H00191715' : '&H00FFFFFF';
  const box = light ? '&H16FFFFFF' : '&H38181615';
  return [
    '[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', 'WrapStyle: 2',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Main,Arial,64,' + face + ',' + face + ',' + box + ',' + box + ',-1,0,0,0,100,100,0,0,3,14,0,2,70,70,245,1',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...cues.map((cue) => 'Dialogue: 0,' + stamp(cue.start, true) + ',' + stamp(cue.end, true) + ',Main,,0,0,0,,' +
      cue.lines.map((line) => line.replace(/[{}\\]/g, '')).join('\\N'))
  ].join('\n');
}

function inputFile(path) {
  return ['-protocol_whitelist', 'file,pipe', '-i', path];
}

async function sceneFragment(dir, staging, scene, settings, index, cues, signal) {
  const filename = 'scene-' + index;
  const result = join(staging, filename + '.mp4');
  if (existsSync(result)) return;
  await writeFile(join(staging, filename + '.ass'), assFile(cues, settings.titleStyle), 'utf8');
  const asset = scene.asset;
  const input = asset.kind === 'image' ? ['-loop', '1', '-framerate', '30'] : ['-ss', String(scene.start)];
  input.push(...inputFile(relative(staging, sourcePath(dir, asset))));
  const selectedAudio = scene.audio ? '1:a:0' : asset.hasAudio ? '0:a:0' : '1:a:0';
  if (scene.audio) input.push('-ss', String(scene.audioStart ?? 0), ...inputFile(relative(staging, sourcePath(dir, scene.audio))));
  else if (!asset.hasAudio) input.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
  const dynamic = settings.style === 'dynamic';
  const filters = [
    dynamic ? 'scale=1152:2048:force_original_aspect_ratio=increase' : 'scale=1080:1920:force_original_aspect_ratio=increase',
    'crop=1080:1920', 'setsar=1', 'fps=30',
    asset.dark ? 'eq=brightness=0.07:gamma=1.12' : 'eq=contrast=1.035',
    'tpad=stop_mode=clone:stop_duration=0.15'
  ];
  if (dynamic && index > 0) filters.push('fade=t=in:st=0:d=0.10');
  if (cues.length) filters.push('ass=' + filename + '.ass');
  await videoTool([
    ...input, '-t', String(scene.duration), '-map', '0:v:0', '-map', selectedAudio,
    '-vf', filters.join(','), '-af', 'loudnorm=I=-16:LRA=11:TP=-1.5,aresample=48000,apad',
    '-c:v', 'libx264', ...encoding, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-ac', '2',
    '-map_metadata', '-1', filename + '.tmp.mp4'
  ], { cwd: staging, signal });
  await rename(join(staging, filename + '.tmp.mp4'), result);
}

function changeJob(ownerId, projectId, id, callback) {
  return updateWorkspace(ownerId, (state) => {
    const project = state.projects.find((item) => item.id === projectId);
    if (!project || project.job?.id !== id) return false;
    callback(project, state);
    return true;
  });
}

async function render(ownerId, projectId, job) {
  const dir = projectDir(ownerId, projectId);
  const staging = join(dir, mediaComponent(job.id));
  const key = ownerId + ':' + projectId;
  const controller = new AbortController();
  controllers.set(key, controller);
  const { signal } = controller;
  try {
    await mkdir(staging, { recursive: true });
    const combined = [];
    const fragments = [];
    let offset = 0;
    for (const [index, source] of job.settings.scenes.entries()) {
      if (signal.aborted) return;
      const scene = job.prepared?.[index] ?? await prepareSpeech(source, dir, job.settings.aiConsent, signal);
      if (scene !== source && !job.prepared?.[index] && !signal.aborted) {
        const active = changeJob(ownerId, projectId, job.id, (project) => {
          project.job.prepared ??= {};
          project.job.prepared[index] = scene;
        });
        if (!active) return;
      }
      fragments.push(scene);
      const track = scene.audio ?? scene.asset;
      const cues = captions(scene.subtitle, scene.duration, scene.speech ? track.transcript?.words : [],
        scene.audio ? scene.audioStart ?? 0 : scene.start);
      combined.push(...cues.map((cue) => ({ ...cue, start: cue.start + offset, end: cue.end + offset })));
      offset += scene.duration;
      await sceneFragment(dir, staging, scene, job.settings, index, cues, signal);
      const active = changeJob(ownerId, projectId, job.id, (project) => {
        project.job.progress = Math.round((index + 1) / job.settings.scenes.length * 82);
      });
      if (!active) return;
    }
    const list = job.settings.scenes.map((scene, index) => "file 'scene-" + index + ".mp4'").join('\n');
    await writeFile(join(staging, 'concat.txt'), list, 'ascii');
    if (!existsSync(join(staging, 'result.mp4'))) {
      const common = ['-f', 'concat', '-safe', '1', '-i', 'concat.txt'];
      const mix = job.settings.music
        ? [
          '-stream_loop', '-1', ...inputFile(relative(staging, sourcePath(dir, job.settings.music))),
          '-filter_complex', '[1:a]volume=0.19[bg];[0:a]asplit=2[voice][side];[bg][side]sidechaincompress=threshold=0.035:ratio=8[duck];[voice][duck]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]',
          '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac'
        ] : ['-map', '0:v', '-map', '0:a', '-c', 'copy'];
      await videoTool([...common, ...mix, '-t', String(offset), '-movflags', '+faststart', 'result.partial.mp4'],
        { cwd: staging, signal });
      await rename(join(staging, 'result.partial.mp4'), join(staging, 'result.mp4'));
    }
    const title = captions(job.settings.title, 1)[0]?.lines ?? [];
    const coverText = assFile([{ lines: title, start: 0, end: 5 }], job.settings.titleStyle)
      .replace(',70,70,245,1', ',70,70,160,1');
    await writeFile(join(staging, 'cover.ass'), coverText, 'utf8');
    await videoTool([
      '-ss', String(Math.min(job.settings.coverAt, offset - 0.1)), '-i', 'result.mp4', '-vf', 'ass=cover.ass',
      '-frames:v', '1', '-q:v', '2', 'cover.jpg'
    ], { cwd: staging, signal });
    const srt = combined.map((cue, index) => [
      index + 1, stamp(cue.start) + ' --> ' + stamp(cue.end), ...cue.lines, ''
    ].join('\n')).join('\n');
    await Promise.all([
      writeFile(join(staging, 'captions.srt'), srt, 'utf8'),
      writeFile(join(staging, 'caption.txt'), job.settings.caption, 'utf8')
    ]);
    if (job.previewOnly) {
      await videoTool([
        '-i', 'result.mp4', '-vf', 'scale=540:960', '-c:v', 'libx264', ...encoding,
        '-c:a', 'copy', '-movflags', '+faststart', 'preview.mp4'
      ], { cwd: staging, signal });
    }
    const version = {
      id: job.id, hash: job.hash, title: job.settings.title,
      createdAt: new Date().toISOString(), duration: offset,
      fragments: fragments.map((scene) => ({
        sceneId: scene.id, assetId: scene.asset.id, audioId: scene.audio?.id ?? null,
        start: scene.start, duration: scene.duration, warnings: scene.warnings, line: scene.line,
        subtitle: scene.subtitle
      }))
    };
    let oldPreview;
    const active = changeJob(ownerId, projectId, job.id, (project, state) => {
      if (job.previewOnly) {
        oldPreview = project.preview;
        project.preview = version;
      } else if (!project.exports.some((entry) => entry.hash === job.hash)) {
        project.exports.push(version);
        state.exportsUsed++;
      }
      project.job = {
        id: job.id, hash: job.hash, status: 'ready', progress: 100,
        attempts: project.job.attempts, elapsedMs: Date.now() - project.job.startedAt
      };
      project.status = job.previewOnly ? 'edit' : 'ready';
    });
    if (active) {
      if (oldPreview && oldPreview.id !== job.id) {
        await rm(join(dir, mediaComponent(oldPreview.id)), { recursive: true, force: true });
      }
      await Promise.all([
        rm(join(staging, 'concat.txt'), { force: true }),
        rm(join(staging, 'cover.ass'), { force: true }),
        ...job.settings.scenes.flatMap((scene, index) => ['.mp4', '.ass'].map((ext) =>
          rm(join(staging, 'scene-' + index + ext), { force: true })))
      ]);
    }
  } catch (error) {
    if (!signal.aborted) {
      try {
        changeJob(ownerId, projectId, job.id, (project) => {
          if (project.job.status !== 'running') return;
          project.job.status = 'failed';
          project.job.errorCode = error.code === 'ENOENT' ? 'tool_missing' : 'render_failed';
          project.job.elapsedMs = Date.now() - project.job.startedAt;
          project.job.error = error.code === 'ENOENT'
            ? 'Установите FFmpeg и проверьте настройки сервера.'
            : 'Не удалось обработать один из этапов. Исходники и правки сохранены. Повторите монтаж.';
          project.status = 'shoot';
        });
      } catch {
        return;
      }
    }
  } finally {
    controllers.delete(key);
  }
}

function candidates(status) {
  const rows = db.prepare('SELECT owner_id, data FROM workspaces').all();
  return rows.flatMap((row) => JSON.parse(row.data).projects
    .filter((project) => project.job?.status === status)
    .map((project) => ({ ownerId: row.owner_id, projectId: project.id, job: project.job })));
}

async function work() {
  if (busy) return;
  busy = true;
  try {
    for (let next; (next = candidates('queued').sort((a, b) => a.job.queuedAt - b.job.queuedAt)[0]);) {
      const { ownerId, projectId, job } = next;
      changeJob(ownerId, projectId, job.id, (project) => {
        project.job.status = 'running';
        project.job.startedAt = Date.now();
        project.job.attempts++;
      });
      await render(ownerId, projectId, job);
    }
  } finally {
    busy = false;
  }
}

async function expireSources() {
  for (const row of db.prepare('SELECT owner_id, data FROM workspaces').all()) {
    const state = JSON.parse(row.data);
    for (const project of state.projects) {
      const exported = Date.parse(project.exports.at(-1)?.createdAt);
      if (!(Date.now() - exported > retainedMs) || ['queued', 'running'].includes(project.job?.status)) continue;
      const stale = project.assets.filter((asset) => (asset.createdAt ?? 0) <= exported);
      if (!stale.length) continue;
      const ids = new Set(stale.map((asset) => asset.id));
      for (const asset of stale) {
        const path = sourcePath(projectDir(row.owner_id, project.id), asset);
        await rm(path, { force: true });
        await rm(path + '.part', { force: true });
      }
      updateWorkspace(row.owner_id, (current) => {
        const target = current.projects.find((item) => item.id === project.id);
        if (!target) return;
        target.assets = target.assets.filter((asset) => !ids.has(asset.id));
        for (const scene of target.scenes) {
          if (ids.has(scene.assetId)) scene.assetId = null;
          if (ids.has(scene.audioId)) scene.audioId = null;
        }
        if (ids.has(target.musicId)) target.musicId = null;
        target.sourcesRemoved = true;
      });
    }
  }
}

export function startEditingQueue() {
  for (const { ownerId, projectId, job } of candidates('running')) {
    changeJob(ownerId, projectId, job.id, (project) => { project.job.status = 'queued'; });
  }
  void work();
  setInterval(() => { void expireSources().catch(() => undefined); }, 60 * 60 * 1000).unref();
}
