import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { appendFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { Router } from 'express';
import { db, updateWorkspace, workspace } from './db.js';
import { clean, fail, find, integer, required } from './business.js';
import { mediaComponent, ownerDir, projectDir, sourcePath, probe, inspectVisual } from './ffmpeg.js';
import { stopRender } from './editing.js';
import { modelAvailable } from './models.js';
import { transcriptFor } from './speech.js';

export const media = Router();
const signingKey = randomBytes(32);
const inFlight = new Set();
const chunkSize = 4 * 1024 * 1024;
const maxBytes = 500 * 1024 * 1024;
const types = {
  '.mp4': 'video', '.mov': 'video', '.webm': 'video', '.jpg': 'image', '.jpeg': 'image', '.png': 'image',
  '.m4a': 'audio', '.mp3': 'audio', '.wav': 'audio', '.ogg': 'audio', '.weba': 'audio'
};

function ownerProject(req) {
  return find(workspace(req.owner.id).projects, req.params.project, 'Видео');
}

function editProject(req, fn) {
  return updateWorkspace(req.owner.id, (state) => fn(find(state.projects, req.params.project, 'Видео'), state));
}

function idle(project) {
  if (['queued', 'running'].includes(project.job?.status)) fail('Дождитесь окончания монтажа.', 409);
}

async function currentSize(path) {
  try { return (await stat(path)).size; } catch (error) {
    if (error.code === 'ENOENT') return 0;
    throw error;
  }
}

media.post('/:project/uploads', async (req, res) => {
  const body = req.body ?? {};
  const name = required(body.name, 'Имя файла', 240);
  const ext = extname(name).toLowerCase();
  const kind = types[ext];
  if (!kind) fail('Загрузите MP4, MOV, JPEG, PNG, M4A, MP3 или WAV.');
  const size = integer(body.size, 'Размер файла', 1, maxBytes);
  const key = required(body.key, 'Идентификатор загрузки', 500);
  const sceneId = clean(body.sceneId, 50) || null;
  const purpose = ['note', 'music', 'speech'].includes(body.purpose) ? body.purpose : 'shot';
  if ((purpose === 'shot') === (kind === 'audio')) fail('Выберите файл для нужной дорожки.');
  if (purpose === 'shot' && !sceneId) fail('Укажите сцену.');
  if (purpose === 'note' && size > 25 * 1024 * 1024) fail('Голосовая заметка должна быть меньше 25 МБ.');
  const asset = editProject(req, (project) => {
    idle(project);
    if (sceneId) find(project.scenes, sceneId, 'Сцена');
    const previous = project.assets.find((row) => row.key === key && row.sceneId === sceneId &&
      row.purpose === purpose && row.size === size && row.status !== 'failed');
    if (previous) return previous;
    const remaining = maxBytes - project.assets.reduce((sum, row) => sum + row.size, 0);
    if (project.assets.length >= 20 || size > remaining) {
      fail('Осталось ' + (20 - project.assets.length) + ' файлов и ' + Math.floor(remaining / 1048576) + ' МБ.');
    }
    const row = { id: randomUUID(), key, name, ext, purpose, size, kind, sceneId, status: 'uploading', createdAt: Date.now() };
    project.assets.push(row);
    return row;
  });
  const dir = projectDir(req.owner.id, req.params.project);
  await mkdir(dir, { recursive: true });
  const offset = asset.status === 'ready' ? size : await currentSize(sourcePath(dir, asset) + '.part');
  res.json({ id: asset.id, offset, status: asset.status, chunkSize });
});

media.put('/:project/uploads/:asset', async (req, res) => {
  const project = ownerProject(req);
  idle(project);
  const asset = find(project.assets, req.params.asset, 'Файл');
  if (asset.status !== 'uploading') fail('Загрузка уже завершена.', 409);
  const offset = integer(req.get('upload-offset'), 'Смещение', 0, asset.size - 1);
  const length = integer(req.get('content-length'), 'Размер части', 1, Math.min(chunkSize, asset.size - offset));
  if (inFlight.has(asset.id)) fail('Часть файла ещё загружается.', 409);
  inFlight.add(asset.id);
  try {
    const path = sourcePath(projectDir(req.owner.id, project.id), asset) + '.part';
    const current = await currentSize(path);
    if (offset !== current) return res.status(409).json({ error: 'Смещение обновилось.', offset: current });
    const chunks = [];
    let received = 0;
    for await (const chunk of req) {
      received += chunk.length;
      if (received > length) fail('Неверный размер части.');
      chunks.push(chunk);
    }
    if (received !== length) fail('Часть файла получена не полностью.');
    find(ownerProject(req).assets, asset.id, 'Файл');
    await appendFile(path, Buffer.concat(chunks));
    res.json({ offset: offset + received });
  } finally {
    inFlight.delete(asset.id);
  }
});

media.post('/:project/uploads/:asset/finish', async (req, res) => {
  const project = ownerProject(req);
  idle(project);
  const asset = find(project.assets, req.params.asset, 'Файл');
  if (asset.status === 'ready') return res.json(workspace(req.owner.id));
  if (inFlight.has(asset.id)) fail('Подождите окончания проверки файла.', 409);
  const path = sourcePath(projectDir(req.owner.id, project.id), asset);
  const partial = path + '.part';
  const inspectPath = await currentSize(partial) === asset.size ? partial : path;
  if (await currentSize(inspectPath) !== asset.size) fail('Загрузка файла не завершена.', 409);
  inFlight.add(asset.id);
  try {
    let details;
    try {
      const info = await probe(inspectPath);
      const video = info.streams?.find((stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic);
      const audio = info.streams?.find((stream) => stream.codec_type === 'audio');
      const duration = Number(video?.duration ?? info.format?.duration);
      const formats = info.format?.format_name.split(',') ?? [];
      if (asset.kind === 'video') {
        const accepted = asset.ext === '.webm' ? ['vp8', 'vp9', 'h264', 'av1'] : ['h264', 'hevc'];
        if (!video || !accepted.includes(video.codec_name) || !formats.some((value) => ['mp4', 'mov', 'webm'].includes(value))) {
          fail('Нужен ролик MP4 или MOV с кодеком H.264 или HEVC.');
        }
      }
      if (asset.kind === 'image' && !['mjpeg', 'png'].includes(video?.codec_name)) fail('Нужен файл JPEG или PNG.');
      if (asset.kind === 'audio' && (!audio || !formats.some((value) => ['mp3', 'wav', 'm4a', 'mov', 'ogg', 'webm'].includes(value)))) {
        fail('Нужен файл M4A, MP3, WAV или запись с микрофона.');
      }
      if (asset.kind !== 'image' && (!Number.isFinite(duration) || duration <= 0)) fail('Не удалось определить длительность.');
      const visual = asset.kind === 'audio' ? {} : await inspectVisual(inspectPath, asset.kind === 'image' ? 0 : duration / 2);
      details = { duration: asset.kind === 'image' ? null : duration, hasAudio: Boolean(audio), ...visual };
    } catch (error) {
      if (error.code === 'ENOENT') fail('На сервере не настроен FFmpeg или FFprobe.', 503);
      await rm(inspectPath, { force: true });
      editProject(req, (current) => { current.assets = current.assets.filter((row) => row.id !== asset.id); });
      fail(error.publicMessage ?? 'Файл не открывается. Загрузите другой исходник.');
    }
    if (inspectPath !== path) await rename(inspectPath, path);
    let response;
    try {
      response = editProject(req, (current) => {
        idle(current);
        const row = find(current.assets, asset.id, 'Файл');
        const used = current.assets.filter((item) => item.id !== asset.id && item.status === 'ready' && item.kind === 'video')
          .reduce((sum, item) => sum + item.duration, 0);
        if (row.kind === 'video' && used + details.duration > 120.15) fail('Осталось ' + Math.max(0, Math.floor(120 - used)) + ' секунд видео.');
        Object.assign(row, details, { status: 'ready' });
        const scene = current.scenes.find((item) => item.id === row.sceneId);
        if (scene) {
          if (row.kind === 'audio') scene.audioId = row.id;
          else if (!scene.assetId || details.duration == null || details.duration >= scene.duration - 0.1) scene.assetId = row.id;
        }
        if (row.purpose === 'music') current.musicId = row.id;
        if (scene && !current.exports.length) current.status = 'shoot';
      });
    } catch (error) {
      await rm(path, { force: true });
      editProject(req, (current) => { current.assets = current.assets.filter((row) => row.id !== asset.id); });
      throw error;
    }
    res.json(response);
  } finally {
    inFlight.delete(asset.id);
  }
});

media.delete('/:project/uploads/:asset', async (req, res) => {
  if (inFlight.has(req.params.asset)) fail('Дождитесь окончания загрузки.', 409);
  const asset = editProject(req, (project) => {
    idle(project);
    const file = find(project.assets, req.params.asset, 'Файл');
    for (const scene of project.scenes) {
      if (scene.assetId === file.id) scene.assetId = null;
      if (scene.audioId === file.id) scene.audioId = null;
    }
    if (project.musicId === file.id) project.musicId = null;
    project.assets = project.assets.filter((row) => row.id !== file.id);
    return file;
  });
  const path = sourcePath(projectDir(req.owner.id, req.params.project), asset);
  await Promise.all([rm(path, { force: true }), rm(path + '.part', { force: true })]);
  res.json(workspace(req.owner.id));
});

media.post('/:project/uploads/:asset/transcribe', async (req, res) => {
  const state = workspace(req.owner.id);
  const project = find(state.projects, req.params.project, 'Видео');
  const asset = find(project.assets, req.params.asset, 'Файл');
  if (!state.profile.aiConsent || !modelAvailable) fail('Для автоматической расшифровки подключите модель и разрешите обработку. Текст можно ввести вручную.', 422);
  if (!asset.hasAudio || asset.status !== 'ready') fail('В файле нет доступной звуковой дорожки.');
  try {
    const original = sourcePath(projectDir(req.owner.id, project.id), asset);
    const result = await transcriptFor(original);
    res.json(editProject(req, (current) => {
      const row = find(current.assets, asset.id, 'Файл');
      row.transcript = result;
      if (row.purpose === 'note') current.transcript = result.text;
    }));
  } catch {
    fail('Расшифровка не удалась. Попробуйте ещё раз или введите текст.', 502);
  }
});

const exportFiles = {
  video: ['result.mp4', 'video/mp4'], cover: ['cover.jpg', 'image/jpeg'],
  subtitles: ['captions.srt', 'application/x-subrip'], caption: ['caption.txt', 'text/plain']
};

function mediaFile(req) {
  const project = ownerProject(req);
  const dir = projectDir(req.owner.id, project.id);
  if (req.params.type === 'source') {
    const asset = find(project.assets, req.params.id, 'Файл');
    if (asset.status !== 'ready') fail('Файл недоступен.', 404);
    return { path: sourcePath(dir, asset), name: asset.name };
  }
  if (['preview', 'preview-cover'].includes(req.params.type)) {
    if (project.preview?.id !== req.params.id) fail('Предпросмотр недоступен.', 404);
    const cover = req.params.type === 'preview-cover';
    const name = cover ? 'cover.jpg' : 'preview.mp4';
    return { path: join(dir, mediaComponent(project.preview.id), name), name, type: cover ? 'image/jpeg' : 'video/mp4' };
  }
  const entry = find(project.exports, req.params.id, 'Версия');
  const file = exportFiles[req.params.type];
  if (!file) fail('Файл недоступен.', 404);
  return { path: join(dir, mediaComponent(entry.id), file[0]), name: file[0], type: file[1] };
}

function signature(req, expires) {
  return createHmac('sha256', signingKey).update([
    req.owner.id, req.params.project, req.params.id, req.params.type, expires
  ].join(':')).digest('hex');
}

media.get('/:project/files/:id/:type/link', (req, res) => {
  mediaFile(req);
  const expires = Date.now() + 15 * 60 * 1000;
  const base = req.originalUrl.split('?')[0].replace(/\/link$/, '');
  res.json({ url: base + '?expires=' + expires + '&key=' + signature(req, expires) });
});

media.get('/:project/files/:id/:type', (req, res) => {
  const expires = Number(req.query.expires);
  const key = typeof req.query.key === 'string' ? req.query.key : '';
  if (!Number.isSafeInteger(expires) || expires < Date.now() || !/^[a-f0-9]{64}$/.test(key) ||
    !timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(signature(req, expires), 'hex'))) fail('Срок ссылки истёк.', 403);
  const file = mediaFile(req);
  if (file.type) res.type(file.type);
  if (req.query.download === '1') res.attachment(file.name);
  res.sendFile(file.path);
});

export async function removeProject(req, res) {
  const id = req.params.project;
  editProject(req, (project, state) => {
    state.publications = state.publications.filter((row) => row.projectId !== id);
    state.projects = state.projects.filter((row) => row.id !== project.id);
  });
  stopRender(req.owner.id, id);
  await rm(projectDir(req.owner.id, id), { recursive: true, force: true, maxRetries: 3 });
  res.json(workspace(req.owner.id));
}

export async function removeOwner(req, res) {
  if (req.body?.confirmation !== 'УДАЛИТЬ') fail('Введите «УДАЛИТЬ» для подтверждения.');
  db.prepare('DELETE FROM owners WHERE id = ?').run(req.owner.id);
  res.clearCookie('mc_session', { path: '/' });
  stopRender(req.owner.id);
  await rm(ownerDir(req.owner.id), { recursive: true, force: true, maxRetries: 3 });
  res.json({ ok: true });
}
