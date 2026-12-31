import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { updateWorkspace, workspace } from './db.js';
import { fail, clean, required, integer, find } from './business.js';
import { modelText, productionContext } from './models.js';
import { plans } from '../shared/domain.js';

export const scripts = Router();
const quota = plans[0].scenarios;
const timings = { 15: [2, 3, 3, 4, 3], 30: [3, 6, 7, 9, 5], 60: [5, 12, 14, 17, 12] };

function stockIdeas(topic) {
  return [
    'Как это устроено: ' + topic,
    'Три детали, на которые стоит обратить внимание: ' + topic,
    'За кадром: ' + topic
  ].map((text) => text.slice(0, 240));
}

function stockScenes(profile, topic, idea) {
  return [
    ['Начало', 'Детали услуги или результата', 'Положите рядом два предмета, которые показывают тему.', 'Сверху или крупно', idea],
    ['Подготовка', 'Материалы и инструменты', 'Покажите первый шаг руками.', 'Крупный план сбоку', 'Начнём с подготовки.'],
    ['Процесс', 'Рабочая поверхность', 'Снимите одно действие от начала до конца.', 'Сбоку на уровне рабочего стола', 'Посмотрите, как меняется результат.'],
    ['Результат', 'Готовая работа', 'Покажите результат, затем выделите одну деталь.', 'Сверху, затем ближе', 'Вот что получилось.'],
    ['Действие зрителя', 'Вывеска, упаковка или экран записи', 'Покажите, как связаться с бизнесом.', 'Прямо, без наклона', profile.booking.slice(0, 140)]
  ].map(([title, subject, action, angle, line]) => ({ title, subject, action, angle, line, subtitle: line, topic }));
}

function currentProject(state, req) {
  return find(state.projects, req.params.project, 'Видео');
}

function requireIdle(project) {
  if (['queued', 'running'].includes(project.job?.status)) fail('Дождитесь окончания монтажа.', 409);
}

function commit(req, res, fn) {
  res.json(updateWorkspace(req.owner.id, (state) => {
    fn(currentProject(state, req), state);
    return state;
  }));
}

scripts.post('/:project/ideas', async (req, res) => {
  const state = workspace(req.owner.id);
  const project = currentProject(state, req);
  requireIdle(project);
  const note = clean(req.body?.transcript, 1200);
  const result = state.profile.aiConsent && await modelText('ideas', 'Верни три разных коротких начала одного ролика.', {
    profile: productionContext(state.profile), topic: project.topic, note
  }, (value) => value.ideas?.length === 3 && new Set(value.ideas).size === 3 && value.ideas.every((idea) => clean(idea, 240)));
  commit(req, res, (current) => {
    requireIdle(current);
    current.transcript = note;
    current.ideas = result ? result.ideas.map((idea) => clean(idea, 240)) : stockIdeas(note || current.topic);
  });
});

scripts.post('/:project/script', async (req, res) => {
  const state = workspace(req.owner.id);
  const project = currentProject(state, req);
  requireIdle(project);
  if (state.scenariosUsed >= quota) fail('Лимит сценариев исчерпан.', 409);
  if (project.scenes.some((scene) => scene.locked || project.assets.some((asset) => asset.sceneId === scene.id))) {
    fail('Редактируйте сцены отдельно, чтобы сохранить закреплённые сцены и исходники.');
  }
  const duration = Number(req.body?.duration);
  if (!Object.hasOwn(timings, duration)) fail('Выберите 15, 30 или 60 секунд.');
  const idea = project.ideas[integer(req.body?.idea, 'Начало ролика', 0, project.ideas.length - 1)];
  const instructions = 'Составь пять сцен с объектом, действием, ракурсом, репликой и титром. ' +
    (project.noFace ? 'Исключи лица и людей целиком, снимай руки, предметы или экран.' : '');
  const result = state.profile.aiConsent && await modelText('script', instructions, {
    profile: productionContext(state.profile), opening: idea, duration, topic: project.topic, note: project.transcript
  }, (value) => value.scenes?.length === 5 && value.scenes.every((scene) =>
    ['title', 'subject', 'action', 'angle', 'line', 'subtitle'].every((key) => clean(scene[key], 240))));
  commit(req, res, (current, latest) => {
    requireIdle(current);
    if (latest.scenariosUsed >= quota) fail('Лимит сценариев исчерпан.', 409);
    if (current.scenes.some((scene) => scene.locked || current.assets.some((asset) => asset.sceneId === scene.id))) {
      fail('Редактируйте сцены отдельно.');
    }
    const source = result?.scenes ?? stockScenes(state.profile, project.topic, idea);
    current.scenes = source.map((scene, index) => ({
      id: randomUUID(), title: clean(scene.title, 80), subject: clean(scene.subject, 180),
      action: clean(scene.action, 240), angle: clean(scene.angle, 120), line: clean(scene.line, 240),
      subtitle: clean(scene.subtitle, 160), duration: timings[duration][index], start: 0,
      locked: false, assetId: null, audioId: null, speech: false
    }));
    current.duration = duration;
    current.caption = project.topic + '\n\n' + state.profile.booking;
    current.status = 'script';
    current.scriptNumber = (current.scriptNumber ?? 0) + 1;
    latest.scenariosUsed++;
  });
});

scripts.patch('/:project/scenes/:scene', (req, res) => commit(req, res, (project, state) => {
  requireIdle(project);
  const scene = find(project.scenes, req.params.scene, 'Сцена');
  const body = req.body ?? {};
  if (body.locked !== undefined) scene.locked = body.locked === true;
  if (body.replace === true) {
    if (scene.locked) fail('Сначала снимите закрепление сцены.');
    scene.subject = scene.subject === 'Предметы и руки' ? 'Готовая работа' : 'Предметы и руки';
    scene.angle = scene.angle === 'Сверху' ? 'Сбоку крупно' : 'Сверху';
    scene.action = 'Выберите одну деталь и снимите её с нового ракурса.';
  }
  for (const [key, length] of Object.entries({ title: 80, subject: 180, action: 240, angle: 120, line: 240, subtitle: 160 })) {
    if (body[key] !== undefined) scene[key] = clean(body[key], length);
  }
  if (body.duration !== undefined) {
    const duration = integer(body.duration, 'Длительность сцены', 1, 60);
    if (project.duration - scene.duration + duration > 60) fail('Ролик не может быть длиннее 60 секунд.');
    project.duration += duration - scene.duration;
    scene.duration = duration;
  }
  if (body.start !== undefined) {
    const time = Number(body.start);
    if (!Number.isFinite(time) || time < 0 || time > 120) fail('Проверьте начало фрагмента.');
    scene.start = Math.round(time * 10) / 10;
  }
  for (const key of ['assetId', 'audioId']) {
    if (body[key] === null) scene[key] = null;
    else if (body[key] !== undefined) {
      const asset = find(project.assets, body[key], 'Файл');
      if (asset.status !== 'ready' || asset.sceneId !== scene.id || (key === 'audioId') !== (asset.kind === 'audio')) {
        fail('Выберите подходящий дубль.');
      }
      scene[key] = asset.id;
      if (key === 'assetId') scene.preferredTake = true;
    }
  }
  if (body.autoSpeech !== undefined) scene.autoSpeech = body.autoSpeech === true;
  if (body.speech !== undefined) scene.speech = body.speech === true;
  if (body.direction) {
    const index = project.scenes.indexOf(scene);
    const other = index + (body.direction === 'up' ? -1 : 1);
    if (other >= 0 && other < project.scenes.length) {
      [project.scenes[index], project.scenes[other]] = [project.scenes[other], project.scenes[index]];
    }
  }
}));

scripts.delete('/:project/scenes/:scene', (req, res) => commit(req, res, (project) => {
  requireIdle(project);
  if (project.scenes.length < 2) fail('Оставьте хотя бы одну сцену.');
  const scene = find(project.scenes, req.params.scene, 'Сцена');
  if (scene.locked) fail('Сначала снимите закрепление сцены.');
  project.scenes = project.scenes.filter((row) => row.id !== scene.id);
  project.duration -= scene.duration;
}));

scripts.patch('/:project/edit', (req, res) => commit(req, res, (project) => {
  requireIdle(project);
  const body = req.body ?? {};
  if (body.topic !== undefined) project.topic = required(body.topic, 'Тема', 220);
  if (body.caption !== undefined) project.caption = clean(body.caption, 2400);
  if (body.style !== undefined) project.style = body.style === 'dynamic' ? 'dynamic' : 'calm';
  if (body.titleStyle !== undefined) project.titleStyle = body.titleStyle === 'light' ? 'light' : 'dark';
  if (body.coverAt !== undefined) project.coverAt = integer(body.coverAt, 'Секунда обложки', 0, Math.max(0, project.duration - 1));
  if (body.musicId === null) project.musicId = null;
  else if (body.musicId !== undefined) {
    const asset = find(project.assets, body.musicId, 'Файл');
    if (asset.kind !== 'audio' || asset.sceneId || asset.status !== 'ready') fail('Выберите загруженную музыку.');
    project.musicId = asset.id;
  }
}));
