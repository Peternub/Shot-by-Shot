import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { media, removeOwner, removeProject } from './media.js';
import { editing } from './editing.js';
import { scripts } from './scripts.js';
import { producer } from './producer.js';
import { updateWorkspace, workspace } from './db.js';
import { requireOwner } from './auth.js';
import { fail, clean, required, integer, date, find, saveBy, makeStrategy, newProject } from './business.js';
import { addDays, dateInZone, metrics, platforms, plans, reportFor } from '../shared/domain.js';
import { writeReport } from './report-pdf.js';

export const cabinet = Router();
cabinet.use(requireOwner);

function write(fn) {
  return (req, res) => res.json(updateWorkspace(req.owner.id, (state) => {
    fn(state, req.body ?? {}, req);
    return state;
  }));
}

function profileFrom(body) {
  const timezone = clean(body.timezone) || 'Europe/Moscow';
  try { dateInZone(timezone); } catch { fail('Выберите часовой пояс.'); }
  const days = Array.isArray(body.days) ? [...new Set(body.days.map((day) => integer(day, 'День съёмки', 0, 6)))] : [];
  if (!days.length) fail('Выберите хотя бы один день съёмки.');
  return {
    name: required(body.name, 'Имя', 80), business: required(body.business, 'Название бизнеса', 120),
    niche: required(body.niche, 'Ниша', 100), city: required(body.city, 'Город', 100),
    services: required(body.services, 'Услуги', 1000), prices: clean(body.prices, 1000),
    audience: required(body.audience, 'Аудитория', 1000), advantage: required(body.advantage, 'Почему выбирают вас', 1000),
    booking: required(body.booking, 'Как записаться', 500), tone: clean(body.tone, 80) || 'Дружелюбный',
    frequency: integer(body.frequency, 'Публикаций в неделю', 1, 7),
    minutes: integer(body.minutes, 'Минут на съёмку', 10, 480), timezone, days,
    aiConsent: body.aiConsent === true, noFace: body.noFace === true, reminders: body.reminders !== false,
    colors: clean(body.colors, 120), references: clean(body.references, 1000),
    desiredPlan: plans.some((plan) => plan.id === body.desiredPlan) ? body.desiredPlan : 'pilot'
  };
}

cabinet.put('/profile', write((state, body) => {
  const first = !state.profile;
  state.profile = profileFrom(body);
  if (!first) return;
  for (const platform of platforms.filter((item) => Array.isArray(body.platforms) && body.platforms.includes(item))) {
    state.accounts.push({ id: randomUUID(), platform, name: state.profile.business, archived: false });
  }
  state.strategy = makeStrategy(state.profile, dateInZone(state.profile.timezone));
}));

cabinet.post('/accounts', write((state, body) => {
  if (!platforms.includes(body.platform)) fail('Выберите площадку.');
  state.accounts.push({ id: randomUUID(), platform: body.platform, name: required(body.name, 'Аккаунт', 120), archived: false });
}));

cabinet.delete('/accounts/:id', write((state, body, req) => {
  find(state.accounts, req.params.id, 'Площадка').archived = true;
}));

cabinet.post('/goals', write((state, body) => {
  if (!Object.hasOwn(metrics, body.metric)) fail('Выберите показатель.');
  const accountId = clean(body.accountId, 50);
  if (accountId && find(state.accounts, accountId, 'Площадка').archived) fail('Площадка в архиве.');
  if (body.metric === 'followers' && !accountId) fail('Для подписчиков выберите площадку.');
  const start = body.metric === 'followers' ? integer(body.start, 'Исходное значение') : 0;
  const target = integer(body.target, 'Целевое значение', start + 1);
  const startDate = date(body.startDate);
  const endDate = date(body.endDate);
  if (endDate < startDate) fail('Дата окончания раньше даты начала.');
  state.goals.unshift({ id: randomUUID(), metric: body.metric, accountId, start, target, startDate, endDate });
}));

cabinet.post('/strategy', write((state, body) => {
  if (!state.profile) fail('Сначала заполните анкету.');
  const goal = body.goalId ? find(state.goals, body.goalId, 'Цель') : state.goals[0];
  const today = dateInZone(state.profile.timezone);
  const next = makeStrategy(state.profile, goal?.startDate > today ? goal.startDate : today, goal);
  if (state.strategy?.confirmed) state.strategyDraft = next;
  else state.strategy = next;
}));

cabinet.post('/strategy/:id/confirm', write((state, body, req) => {
  const plan = [state.strategy, state.strategyDraft].find((item) => item?.id === req.params.id);
  if (!plan) fail('Стратегия не найдена.', 404);
  if (plan.confirmed) return;
  plan.confirmed = true;
  if (state.strategyDraft?.id === plan.id) {
    const linked = state.projects.filter((row) => row.taskId && state.strategy.tasks.some((task) => task.id === row.taskId));
    const retained = state.strategy.tasks.filter((task) => linked.some((row) => row.taskId === task.id));
    plan.tasks = [...retained, ...plan.tasks].sort((a, b) => a.date.localeCompare(b.date));
    state.strategy = plan;
    delete state.strategyDraft;
  }
}));

cabinet.patch('/strategy/:planId/tasks/:id', write((state, body, req) => {
  const plan = [state.strategy, state.strategyDraft].find((item) => item?.id === req.params.planId);
  if (!plan) fail('Стратегия не найдена.', 404);
  const task = find(plan.tasks, req.params.id, 'Задача');
  const linked = state.projects.find((project) => project.taskId === task.id);
  if (linked && state.publications.some((row) => row.projectId === linked.id)) fail('Видео уже опубликовано.');
  if (body.date !== undefined) {
    const next = date(body.date);
    if (plan.tasks.some((row) => row.id !== task.id && row.date === next)) fail('На эту дату уже есть задача.');
    const shift = Math.round((Date.parse(next) - Date.parse(task.date)) / 86400000);
    task.date = next;
    task.shootDate = addDays(task.shootDate, shift);
    if (linked) linked.date = next;
  }
  if (body.topic !== undefined) task.topic = required(body.topic, 'Тема', 200);
}));

cabinet.post('/projects', write((state, body) => {
  if (!state.profile) fail('Сначала заполните анкету.');
  const task = body.taskId ? find(state.strategy?.tasks ?? [], body.taskId, 'Задача') : null;
  if (task && state.projects.some((item) => item.taskId === task.id)) return;
  const topic = task?.topic ?? required(body.topic, 'Тема', 220);
  state.projects.unshift(newProject(topic, state.profile, {
    taskId: task?.id ?? null,
    date: task?.date ?? (body.date ? date(body.date) : null)
  }));
}));

cabinet.put('/projects/:id/schedule', write((state, body, req) => {
  const project = find(state.projects, req.params.id, 'Видео');
  const account = find(state.accounts, body.accountId, 'Площадка');
  if (account.archived) fail('Площадка в архиве.');
  if (state.publications.some((row) => row.projectId === project.id && row.accountId === account.id)) fail('Ролик уже опубликован на этой площадке.');
  const planned = date(body.date);
  project.placements ??= [];
  saveBy(project.placements, { accountId: account.id, date: planned }, ['accountId']);
}));

cabinet.delete('/projects/:id/schedule/:account', write((state, body, req) => {
  const project = find(state.projects, req.params.id, 'Видео');
  project.placements = (project.placements ?? []).filter((row) => row.accountId !== req.params.account);
}));

cabinet.post('/publications', write((state, body) => {
  const project = find(state.projects, body.projectId, 'Видео');
  if (!project.exports.length) fail('Сначала соберите видео.');
  const account = find(state.accounts, body.accountId, 'Площадка');
  if (account.archived) fail('Площадка в архиве.');
  let url;
  try { url = new URL(body.url); } catch { fail('Вставьте ссылку на публикацию.'); }
  if (!['https:', 'http:'].includes(url.protocol)) fail('Вставьте ссылку на публикацию.');
  if (state.publications.some((row) => row.accountId === account.id && row.url === url.href)) {
    fail('Такая публикация уже добавлена.');
  }
  const version = body.exportId ? find(project.exports, body.exportId, 'Версия') : project.exports.at(-1);
  project.placements = (project.placements ?? []).filter((row) => row.accountId !== account.id);
  state.publications.push({
    id: randomUUID(), projectId: project.id, exportId: version.id, accountId: account.id,
    url: url.href, date: date(body.date), samples: [], leads: []
  });
}));

cabinet.put('/publications/:id/sample', write((state, body, req) => {
  const publication = find(state.publications, req.params.id, 'Публикация');
  const measured = date(body.date);
  if (measured < publication.date) fail('Замер не может быть раньше публикации.');
  const optional = (value, label, max) => value === '' || value == null ? null : integer(value, label, 0, max);
  saveBy(publication.samples, {
    date: measured, views: optional(body.views, 'Просмотры'), reactions: optional(body.reactions, 'Реакции'),
    retention: optional(body.retention, 'Удержание', 100), source: 'Вручную'
  }, ['date']);
}));

cabinet.post('/publications/:id/leads', write((state, body, req) => {
  const publication = find(state.publications, req.params.id, 'Публикация');
  const id = required(body.code, 'Номер заявки', 100).toLowerCase();
  if (state.publications.some((row) => row.leads.some((lead) => lead.id === id))) fail('Эта заявка уже учтена.');
  const received = date(body.date);
  if (received < publication.date) fail('Заявка не может быть раньше публикации.');
  publication.leads.push({ id, date: received });
}));

cabinet.put('/followers', write((state, body) => {
  find(state.accounts, body.accountId, 'Площадка');
  saveBy(state.followers, {
    accountId: body.accountId, date: date(body.date), count: integer(body.count, 'Подписчики'), source: 'Вручную'
  }, ['accountId', 'date']);
}));

cabinet.get('/report.pdf', (req, res) => {
  const start = date(req.query.start);
  const end = date(req.query.end);
  if (end < start) fail('Проверьте период.');
  const state = workspace(req.owner.id);
  const report = reportFor(state, start, end, clean(req.query.account));
  writeReport(res, state, report);
});

cabinet.delete('/publications/:id', write((state, body, req) => {
  find(state.publications, req.params.id, 'Публикация');
  state.publications = state.publications.filter((row) => row.id !== req.params.id);
}));
cabinet.get('/state', (req, res) => res.json(workspace(req.owner.id)));
cabinet.delete('/owner', removeOwner);
cabinet.delete('/projects/:project', removeProject);
cabinet.use('/projects', scripts, media, editing);
cabinet.use('/producer', producer);
