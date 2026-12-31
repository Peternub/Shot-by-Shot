export const sections = [
  ['overview', 'Обзор', 'layout-dashboard'],
  ['goals', 'Цели', 'target'],
  ['videos', 'Создание видео', 'clapperboard'],
  ['producer', 'ИИ-продюсер', 'sparkles'],
  ['settings', 'Настройки', 'settings'],
  ['plan', 'Мой тариф', 'wallet']
];

export const niches = ['Кофейня', 'Барбершоп', 'Салон красоты', 'Мастерская', 'Частный специалист', 'Другое'];
export const platforms = ['Reels', 'TikTok', 'YouTube Shorts', 'VK Клипы'];
export const metrics = {
  followers: 'Подписчики', videos: 'Ролики', views: 'Просмотры', leads: 'Заявки'
};
export const plans = [
  { id: 'pilot', name: 'Пилот', price: 0, scenarios: 10, exports: 1, caption: 'Один пробный экспорт без карты' },
  { id: 'solo', name: 'Автор', price: 1490, scenarios: 30, exports: 8, caption: 'Для регулярных публикаций', soon: true },
  { id: 'studio', name: 'Студия', price: 3990, scenarios: 90, exports: 24, caption: 'Для активного контент-плана', soon: true }
];

export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function dateInZone(timezone = 'Europe/Moscow', when = new Date()) {
  const values = Object.fromEntries(new Intl.DateTimeFormat('ru-RU', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(when).map(({ type, value }) => [type, value]));
  return [values.year, values.month, values.day].join('-');
}

export function addDays(date, count) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}

export function weekDay(date) {
  return (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7;
}

export function dateRange(date, period) {
  if (period === 'month') {
    const first = date.slice(0, 7) + '-01';
    const last = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0));
    return [first, last.toISOString().slice(0, 10)];
  }
  const monday = addDays(date, -weekDay(date));
  return [monday, addDays(monday, 6)];
}

export function progress(start, target, current) {
  if (current == null || target <= start) return null;
  return Math.round((current - start) / (target - start) * 100);
}

function latest(rows, cutoff) {
  return rows.filter((row) => row.date <= cutoff).sort((a, b) => b.date.localeCompare(a.date))[0];
}

export function reportFor(state, start, end, accountId = '') {
  const inPeriod = (date) => date >= start && date <= end;
  const byAccount = (row) => !accountId || row.accountId === accountId;
  const publications = state.publications.filter((row) => byAccount(row) && row.date <= end);
  const recent = publications.filter((row) => inPeriod(row.date));
  const measured = publications.map((row) => {
    const samples = row.samples ?? [];
    const baseline = latest(samples, addDays(start, -1)) ?? samples.find((sample) => sample.date === start);
    const current = latest(samples, end);
    const baselineViews = row.date >= start ? 0 : baseline?.views;
    const views = current?.date >= start && current.views != null && baselineViews != null
      ? current.views - baselineViews : null;
    const week = samples.find((sample) => sample.date === addDays(row.date, 7) && sample.date <= end);
    return { ...row, views, weekViews: week?.views ?? null, measuredAt: current?.date ?? null };
  });
  const relevant = measured.filter((row) => inPeriod(row.date) || row.measuredAt >= start);
  const accounts = state.accounts.filter((account) => (!accountId || account.id === accountId) &&
    (!account.archived || state.followers.some((row) => row.accountId === account.id)));
  const followers = accounts.map((account) => {
    const rows = state.followers.filter((row) => row.accountId === account.id).sort((a, b) => a.date.localeCompare(b.date));
    const first = latest(rows, start);
    const last = latest(rows, end);
    const delta = first && last && last.date >= start ? last.count - first.count : null;
    return {
      account, start: first?.count ?? null, end: last?.date >= start ? last.count : null, delta,
      growth: delta != null && first.count > 0 ? Math.round(delta / first.count * 1000) / 10 : null,
      points: rows.filter((row) => inPeriod(row.date)), measuredAt: last?.date ?? null
    };
  });
  const leadIds = new Set(publications.flatMap((row) => (row.leads ?? []).filter((lead) => inPeriod(lead.date)).map((lead) => lead.id)));
  const viewRows = relevant.filter((row) => row.views != null);
  const planned = (state.strategy?.confirmed ? state.strategy.tasks : []).filter((row) => inPeriod(row.date));
  return {
    start, end, placements: recent.length, unique: new Set(recent.map((row) => row.projectId)).size,
    views: viewRows.length ? viewRows.reduce((total, row) => total + row.views, 0) : null,
    incomplete: viewRows.length < relevant.length, leads: leadIds.size,
    followers, planned: planned.length, publications: relevant,
    best: relevant.filter((row) => row.weekViews != null).sort((a, b) => b.weekViews - a.weekViews).slice(0, 3)
  };
}

export function goalValue(state, goal, today) {
  if (goal.metric === 'followers') {
    const row = latest(state.followers.filter((item) => item.accountId === goal.accountId && item.date >= goal.startDate),
      today < goal.endDate ? today : goal.endDate);
    return row?.count ?? null;
  }
  const end = today < goal.endDate ? today : goal.endDate;
  if (end < goal.startDate) return 0;
  const report = reportFor(state, goal.startDate, end, goal.accountId);
  return { videos: report.unique, views: report.views, leads: report.leads }[goal.metric];
}
