import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchLine } from '../server/speech.js';
import { makeStrategy } from '../server/business.js';
import { progress, reportFor } from '../shared/domain.js';

test('Четыре недели укладываются в три публикации и не добавляют цены', () => {
  const profile = { minutes: 60, days: [0, 3], frequency: 3, services: 'Фильтр-кофе', booking: 'Записаться по ссылке' };
  const strategy = makeStrategy(profile, '2026-02-02');
  assert.equal(strategy.tasks.length, 12);
  assert.equal(new Set(strategy.tasks.map((task) => task.date)).size, 12);
  assert.ok(strategy.tasks.every((task) => task.service === 'Фильтр-кофе'));
  assert.ok(strategy.tasks.every((task) => task.shootDate <= task.date));
  assert.equal(strategy.confirmed, false);
  assert.equal(makeStrategy({ ...profile, days: [0], minutes: 20 }, '2026-02-02').frequency, 1);
});

test('Отчёт учитывает прирост счётчика, разные размещения и пропуски', () => {
  const state = {
    accounts: [{ id: 'shorts' }, { id: 'vk' }],
    followers: [{ accountId: 'shorts', count: 0, date: '2026-02-02' }, { accountId: 'shorts', count: 60, date: '2026-02-08' }],
    publications: [
      { projectId: 'video', accountId: 'shorts', date: '2026-02-01', samples: [
        { views: 400, date: '2026-02-02' }, { views: 950, date: '2026-02-08' }
      ] },
      { projectId: 'video', accountId: 'vk', date: '2026-02-01', samples: [] }
    ]
  };
  const weekly = reportFor(state, '2026-02-02', '2026-02-08');
  assert.equal(weekly.views, 550);
  assert.equal(weekly.followers[0].delta, 60);
  assert.equal(weekly.followers[0].growth, null);
  const monthly = reportFor(state, '2026-02-01', '2026-02-28');
  assert.equal(monthly.unique, 1);
  assert.equal(monthly.placements, 2);
  assert.equal(monthly.incomplete, true);
  assert.equal(progress(800, 1000, 860), 30);
  assert.equal(progress(800, 1000, 780), -10);
  assert.equal(progress(800, 1000, null), null);
});

test('Временные метки указывают на полную реплику после неудачного начала', () => {
  const spoken = {
    text: 'Как… Как это устроено?',
    words: [
      { word: 'Как', start: 0.1, end: 0.3 },
      { word: 'Как', start: 1.1, end: 1.3 },
      { word: 'это', start: 1.4, end: 1.7 },
      { word: 'устроено?', start: 1.8, end: 2.4 }
    ]
  };
  assert.deepEqual(matchLine('Как это устроено?', spoken), { full: true, start: 1.1, end: 2.4 });
  assert.deepEqual(matchLine('Как это работает?', spoken), { full: false });
});
