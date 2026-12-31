import { randomUUID } from 'node:crypto';
import { addDays, weekDay } from '../shared/domain.js';

export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status, publicMessage: message });
}

export function clean(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function required(value, label, max) {
  const text = clean(value, max);
  if (!text) fail('Заполните поле «' + label + '».');
  return text;
}

export function integer(value, label, min = 0, max = 1000000000) {
  if (!['string', 'number'].includes(typeof value) || String(value).trim() === '') {
    fail('Укажите число в поле «' + label + '».');
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) fail('Проверьте поле «' + label + '».');
  return number;
}

export function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Проверьте дату.');
  const parsed = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail('Проверьте дату.');
  return value;
}

export function find(rows, id, type = 'Запись') {
  const row = rows.find((item) => item.id === id);
  if (!row) fail(type + ' не найдена.', 404);
  return row;
}

export function saveBy(rows, item, keys) {
  const index = rows.findIndex((row) => keys.every((key) => row[key] === item[key]));
  if (index >= 0) rows[index] = item;
  else rows.push(item);
}

export function makeStrategy(profile, start, goal) {
  const topic = profile.services.split(/[,\n;]+/).find((part) => part.trim())?.trim() || 'Ваша работа';
  const pillars = [
    { title: 'Показать процесс', action: profile.booking, idea: 'Как проходит работа: ' + topic },
    { title: 'Снять вопрос клиента', action: 'Сохранить ролик перед обращением', idea: 'Что стоит знать о работе: ' + topic },
    { title: 'Познакомить с результатом', action: profile.booking, idea: 'Один результат и детали: ' + topic }
  ];
  const limit = Math.max(1, Math.floor(profile.minutes / 20) * profile.days.length);
  const target = goal?.metric === 'videos' ? goal.target : profile.frequency * 4;
  const range = goal?.metric === 'videos'
    ? Math.max(1, Math.round((Date.parse(goal.endDate) - Date.parse(goal.startDate)) / 86400000) + 1)
    : 28;
  const desired = Math.min(7, Math.ceil(target * 7 / range));
  const shootingDays = Array.from({ length: 7 }, (_, index) => index)
    .filter((index) => profile.days.includes(weekDay(addDays(start, index))));
  const capacity = Math.min(desired, limit, 7);
  const slots = [...shootingDays, ...Array.from({ length: 7 }, (_, index) => index)
    .filter((index) => !shootingDays.includes(index))].slice(0, capacity).sort((a, b) => a - b);
  const tasks = [];
  for (let week = 0; week < 4; week++) {
    for (const slot of slots) {
      if (tasks.length >= target && goal?.metric === 'videos' && range <= 28) break;
      const pillar = pillars[tasks.length % pillars.length];
      tasks.push({
        id: randomUUID(), date: addDays(start, week * 7 + slot),
        shootDate: addDays(start, week * 7 + (shootingDays.filter((day) => day <= slot).at(-1) ?? shootingDays[0] ?? slot)),
        topic: pillar.idea, pillar: pillar.title, action: pillar.action, service: topic, goalId: goal?.id ?? null
      });
    }
  }
  return {
    id: randomUUID(), start, confirmed: false, pillars, tasks, frequency: capacity,
    warning: capacity < desired ? 'На съёмку запланировано меньше времени. Предлагаем ' + capacity + ' публикаций в неделю.' : ''
  };
}

export function newProject(topic, profile, { taskId = null, date: scheduled = null } = {}) {
  return {
    id: randomUUID(), topic, taskId, date: scheduled, noFace: profile.noFace,
    createdAt: new Date().toISOString(), status: 'idea', ideas: [], scenes: [],
    duration: 30, style: 'calm', caption: '', exports: [], assets: [], job: null
  };
}
