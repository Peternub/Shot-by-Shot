import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { updateWorkspace, workspace } from './db.js';
import { clean, fail, find, newProject, required } from './business.js';
import { modelText, productionContext } from './models.js';
import { addDays, dateInZone, dateRange, plans, reportFor } from '../shared/domain.js';

export const producer = Router();

producer.post('/chats', (req, res) => {
  const id = randomUUID();
  const state = updateWorkspace(req.owner.id, (current) => {
    current.chats.unshift({ id, title: 'Новый диалог', messages: [] });
  });
  res.json({ id, state });
});

function batch(state, today) {
  const existing = new Set([
    ...state.projects.map((row) => row.date),
    ...(state.strategy?.confirmed ? state.strategy.tasks.map((row) => row.date) : [])
  ]);
  const topics = state.strategy?.pillars.map((pillar) => pillar.idea) ?? [
    'Покажите один рабочий процесс', 'Ответьте на вопрос клиента', 'Снимите результат крупным планом'
  ];
  const rows = [];
  for (let offset = 1; rows.length < 3 && offset < 30; offset++) {
    const day = addDays(today, offset);
    if (!existing.has(day)) rows.push({ date: day, topic: topics[rows.length] });
  }
  return rows;
}

producer.post('/chats/:id/messages', async (req, res) => {
  const prompt = required(req.body?.text, 'Сообщение', 1600);
  const state = workspace(req.owner.id);
  if (!state.profile) fail('Сначала заполните анкету.');
  const chat = find(state.chats, req.params.id, 'Беседа');
  const today = dateInZone(state.profile.timezone);
  const [start, end] = dateRange(addDays(today, -7), 'week');
  const report = reportFor(state, start, end);
  const pending = state.projects.filter((row) => row.status !== 'ready').slice(0, 3);
  const links = (report.best.length ? report.best.map((row) => row.projectId) : pending.map((row) => row.id))
    .filter((id, index, list) => list.indexOf(id) === index);
  const wantsBatch = /(?:три|3).*(?:ролик|сценар)|(?:ролик|сценар).*(?:на неделю)/iu.test(prompt);
  const review = /неделю|отч[её]т|результат/iu.test(prompt);
  const drafts = wantsBatch ? batch(state, today) : [];
  const suggestion = drafts.length ? { id: randomUUID(), status: 'pending', drafts } : null;
  let answer;
  if (suggestion) {
    answer = 'Подготовил темы и даты. После подтверждения появятся черновики и задачи. ' +
      'Создание черновиков не расходует лимит. Останется ' + Math.max(0, plans[0].scenarios - state.scenariosUsed) + ' сценариев.';
  } else {
    const data = state.profile.aiConsent && await modelText('chat',
      'Дай короткий конкретный ответ. Если данных мало, предложи проверяемый эксперимент. Не приписывай ролику рост подписчиков.',
      {
        profile: productionContext(state.profile), prompt, history: chat.messages.slice(-6).map(({ role, text }) => ({ role, text })),
        projects: pending.map(({ topic, status, date }) => ({ topic, status, date })),
        report: { placements: report.placements, views: report.views, leads: report.leads, incomplete: report.incomplete }
      }, (value) => clean(value.answer, 4000));
    if (data) answer = clean(data.answer, 4000);
    else if (review && report.placements) {
      answer = 'За прошлую неделю: ' + report.unique + ' видео, ' + report.placements + ' размещений и ' +
        report.leads + ' отмеченных заявок. Сравните просмотры роликов на седьмой день. ' +
        'На следующей неделе проверьте одно изменение: начните один ролик с результата, другой — с процесса.';
    } else if (review) {
      answer = 'Замеров пока мало. На следующей неделе опубликуйте два ролика об одной услуге с разными первыми кадрами. ' +
        'Внесите просмотры и заявки на седьмой день и сравните.';
    } else {
      answer = pending.length
        ? 'Продолжите «' + pending[0].topic + '». Для первой сцены снимите одну деталь крупно при дневном свете.'
        : 'Снимите один короткий процесс для услуги «' + state.profile.services.split(/[,\n]/)[0].trim() +
          '». Начните с результата, затем покажите один шаг и завершите приглашением связаться с вами.';
    }
  }

  res.json(updateWorkspace(req.owner.id, (current) => {
    const target = find(current.chats, chat.id, 'Беседа');
    if (!target.messages.length) target.title = prompt.slice(0, 50);
    target.messages.push(
      { id: randomUUID(), role: 'owner', text: prompt },
      { id: randomUUID(), role: 'producer', text: answer, links, suggestion }
    );
  }));
});

producer.post('/chats/:id/suggestions/:suggestion', (req, res) => {
  res.json(updateWorkspace(req.owner.id, (state) => {
    const chat = find(state.chats, req.params.id, 'Беседа');
    const proposed = chat.messages.find((row) => row.suggestion?.id === req.params.suggestion)?.suggestion;
    if (!proposed) fail('Предложение не найдено.', 404);
    if (proposed.status !== 'pending') return;
    if (req.body?.action === 'reject') {
      proposed.status = 'rejected';
      return;
    }
    if (req.body?.action !== 'apply') fail('Выберите действие.');
    const occupied = state.projects.some((project) => proposed.drafts.some((draft) => draft.date === project.date));
    if (occupied) fail('Расписание успело измениться. Запросите новый план.', 409);
    for (const draft of proposed.drafts) {
      state.projects.unshift(newProject(draft.topic, state.profile, { date: draft.date }));
    }
    proposed.status = 'applied';
  }));
});
