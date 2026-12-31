import { addDays, dateRange, goalValue, metrics, niches, platforms, progress, reportFor, sections, weekdays } from '/shared/domain.js';
import {
  activeAccounts, brand, button, check, e, empty, field, icon, nav, nf, pill, pilot,
  projectHref, select, shortDate, signed, statusLabel, store, submit, textarea, today
} from './ui.js';
import { pricing } from './landing.js';

export const headings = {
  overview: ['Обзор', 'Задачи, публикации и результаты вашего бизнеса.'],
  goals: ['Цели', 'Выберите показатель и спланируйте публикации на месяц.'],
  videos: ['Создание видео', 'Управляйте сценариями, исходниками и готовыми роликами.'],
  producer: ['ИИ-продюсер', 'Обсудите идеи и подготовьте следующую неделю.'],
  settings: ['Настройки', 'Данные бизнеса, аккаунты площадок и напоминания.'],
  plan: ['Мой тариф', 'Условия пробного доступа и остаток лимитов.']
};

export function shell(content) {
  const section = store.section;
  const [title, description] = headings[section] ?? headings.overview;
  const ownerName = store.data.profile.name || store.data.profile.business;
  return `<div class="workspace">
      <aside class="sidebar ${store.menu ? 'open' : ''}">
        <div class="sidebar-brand">${brand('#/overview')}<button class="icon-btn close-mobile" data-action="menu" aria-label="Закрыть меню">${icon('x')}</button></div>
        <div class="workspace-label"><div class="workspace-icon">${icon('store')}</div><div><strong>${e(store.data.profile.business)}</strong><small>Рабочее пространство</small></div></div>
        <nav class="side-nav" aria-label="Разделы кабинета">${sections.map(([key, name, symbol]) =>
          `<a href="#/${key}" ${key === section ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${name}</span></a>`).join('')}</nav>
        <div class="side-bottom"><div class="avatar">${e(ownerName.slice(0, 1).toUpperCase())}</div><div><strong>${e(ownerName)}</strong><small>Владелец</small></div>
          <button type="button" class="icon-btn" data-action="logout" aria-label="Выйти">${icon('log-out')}</button></div>
      </aside>
      ${store.menu ? '<button class="menu-scrim" data-action="menu" aria-label="Закрыть меню"></button>' : ''}
      <div class="workspace-main"><header class="workspace-top">
        <div class="flex"><button type="button" class="icon-btn open-mobile" data-action="menu" aria-label="Открыть меню" aria-expanded="${store.menu}">${icon('menu')}</button>
          <span class="crumb">Кабинет</span>${icon('chevron-right')}<strong>${title}</strong></div>
        <div class="workspace-date">${icon('calendar-days')} ${shortDate(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </header><main class="workspace-content">
        ${store.project && section === 'videos' ? '' : `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>
          ${section === 'videos' ? button('Новый ролик', 'new-project', { symbol: 'plus', variant: 'primary' }) : ''}</div>`}
        ${content}
      </main></div>
    </div>`;
}

const timezones = ['Europe/Moscow', 'Europe/Kaliningrad', 'Europe/Samara', 'Asia/Yekaterinburg', 'Asia/Omsk', 'Asia/Novosibirsk', 'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Yakutsk', 'Asia/Vladivostok', 'Asia/Magadan', 'Asia/Kamchatka', 'Asia/Almaty', 'Europe/Minsk', 'Europe/Berlin', 'UTC'];

export function onboarding() {
  const questions = [
    ['Как называется ваш бизнес?', 'business', 'Например, кофейня «Зерно»'],
    ['В какой сфере вы работаете?', 'niche'],
    ['Что вы предлагаете клиентам?', 'services', 'Например, кофе и свежая выпечка'],
    ['Кто ваши клиенты?', 'audience', 'Например, жители района и сотрудники соседних офисов']
  ];
  return `<main class="onboarding"><header>${brand('/')}${button('Выйти', 'logout', { variant: 'text-btn', symbol: 'log-out' })}</header>
    <form id="profile-form" class="form-stack" data-onboarding novalidate>
      <div class="flex between"><strong id="question-count">Шаг 1 из ${questions.length}</strong><progress max="${questions.length}" value="1" aria-label="Заполнение анкеты"></progress></div>
      ${questions.map(([question, name, example], i) => `<fieldset ${i ? 'hidden' : ''}>
        <legend id="label-${name}">${question}</legend>
        ${name === 'niche'
          ? `<select name="niche" aria-labelledby="label-niche" required><option value="">Выберите сферу</option>${niches.map(niche => `<option>${e(niche)}</option>`).join('')}</select>`
          : `<input name="${name}" aria-labelledby="label-${name}" placeholder="${e(example)}" maxlength="${name === 'business' ? 120 : 1000}" required>`}
      </fieldset>`).join('')}
      <div class="form-actions">
        <button type="button" class="btn secondary" data-action="previous-question" hidden>Назад</button>
        ${submit('Далее')}
      </div>
    </form></main>`;
}

function profileForm() {
  const p = store.data.profile;
  const timeOptions = [...new Set([p.timezone, ...timezones])];
  return `<form id="profile-form" class="form-stack">
    <fieldset><legend>Как вас зовут и чем вы занимаетесь?</legend><div class="form-grid">
      ${field('Ваше имя', 'name', p.name, { placeholder: 'Анна', required: false })}
      ${field('Название бизнеса', 'business', p.business, { placeholder: 'Кофейня «Зерно»' })}
      ${select('Ниша', 'niche', niches, p.niche)}
      ${field('Город', 'city', p.city, { placeholder: 'Москва', required: false })}
    </div></fieldset>
    <fieldset><legend>Что вы предлагаете клиентам?</legend><div class="form-grid">
      ${textarea('Услуги или продукты', 'services', p.services)}
      ${textarea('Цены, если хотите их использовать', 'prices', p.prices, false)}
      ${textarea('Кто ваши клиенты', 'audience', p.audience)}
      ${textarea('Почему выбирают вас', 'advantage', p.advantage, false)}
      ${field('Как записаться или сделать заказ', 'booking', p.booking, { placeholder: 'Напишите в сообщения сообщества', required: false })}
    </div></fieldset>
    <fieldset><legend>Как должны выглядеть ваши ролики?</legend><div class="form-grid">
      ${field('Фирменные цвета', 'colors', p.colors, { placeholder: 'Оливковый и кремовый', required: false })}
      ${textarea('Ссылки на фото, логотип и примеры работ', 'references', p.references, false, 2)}
      ${select('Тон', 'tone', ['Дружелюбный', 'Спокойный', 'Деловой', 'Энергичный'], p.tone)}
    </div><div class="check-stack">${check('Снимать без лица', 'noFace', p.noFace)}</div></fieldset>
    <fieldset><legend>Когда и где будете публиковать видео?</legend><div class="form-grid">
      ${select('Часовой пояс', 'timezone', timeOptions, p.timezone)}
      ${field('Публикаций в неделю', 'frequency', p.frequency, { type: 'number', extra: 'min="1" max="7"' })}
      ${field('Минут за один день съёмки', 'minutes', p.minutes, { type: 'number', extra: 'min="10" max="480"' })}
    </div><p class="form-label">Дни съёмки</p><div class="check-row">${weekdays.map((day, i) => check(day, 'days', p.days.includes(i), i)).join('')}</div>
    <div class="check-stack">${check('Показывать напоминания в кабинете', 'reminders', p.reminders)}
      ${check('Разрешить отправку данных и выбранных записей в настроенную ИИ-модель', 'aiConsent', p.aiConsent)}</div></fieldset>
    <div class="form-actions">
      ${submit('Сохранить настройки')}
    </div>
  </form>`;
}

function nextAction() {
  const data = store.data;
  const unfinished = data.projects.find((project) => project.status !== 'ready');
  if (unfinished?.preview && unfinished.job?.status === 'ready') {
    return {
      title: unfinished.topic, text: 'Посмотрите ролик и внесите правки перед экспортом.',
      action: nav('Открыть предпросмотр', projectHref(unfinished.id) + '/export', 'accent', 'arrow-up-right')
    };
  }
  if (unfinished) {
    const missing = unfinished.scenes.findIndex((scene) => !scene.assetId);
    return {
      title: unfinished.topic, text: unfinished.status === 'edit' ? 'Монтаж запущен. Здесь появится готовый файл.' :
        missing >= 0 ? 'Следующий шаг — подготовить исходник для сцены ' + (missing + 1) + '.' : 'Продолжите с сохранённого шага.',
      action: nav(missing >= 0 ? 'Снять кадр ' + (missing + 1) + ' из ' + unfinished.scenes.length : 'Открыть черновик',
        projectHref(unfinished.id) + (missing >= 0 ? '/shoot' : ''), 'accent', 'arrow-up-right')
    };
  }
  if (!data.strategy?.confirmed) return {
    title: 'Утвердите первый план', text: 'Посмотрите рубрики и расписание, затем выберите первый ролик для съёмки.',
    action: nav('Открыть стратегию', '#/goals', 'accent', 'arrow-up-right')
  };
  const planned = data.strategy.tasks.find((task) => task.date >= today() && !data.projects.some((project) => project.taskId === task.id));
  const refresh = data.profile.reminders && data.publications.find((row) =>
    [1, 7].some((day) => today() >= addDays(row.date, day) && !row.samples.some((sample) => sample.date >= addDays(row.date, day))));
  if (refresh) return {
    title: 'Обновите статистику', text: 'Добавьте показатели публикации для следующего отчёта.',
    action: button('Внести замер', 'sample', { value: refresh.id, variant: 'accent', right: 'arrow-up-right' })
  };
  if (planned) return {
    title: planned.topic, text: 'Съёмка ' + shortDate(planned.shootDate) + ' · публикация ' + shortDate(planned.date),
    action: button('Начать ролик', 'start-task', { value: planned.id, variant: 'accent', right: 'arrow-up-right' })
  };
  return { title: 'Снимите следующий ролик', text: 'Начните со своей темы или голосовой заметки.',
    action: button('Новый ролик', 'new-project', { variant: 'accent', right: 'arrow-up-right' }) };
}

function goalSummary(goal, compact = false) {
  if (!goal) return empty('target', 'Активной цели пока нет.', button('Добавить цель', 'goal'));
  const current = goalValue(store.data, goal, today());
  const percent = progress(goal.start, goal.target, current);
  return `<div class="goal-summary"><div class="flex between"><strong>${metrics[goal.metric]}</strong>
    ${pill(percent == null ? 'Нет замера' : signed(percent) + '%', percent < 0 ? 'warm' : 'green')}</div>
    <div class="goal-numbers"><strong>${nf(current)}</strong><span> / ${nf(goal.target)}</span></div>
    <progress max="100" value="${Math.max(0, Math.min(100, percent ?? 0))}" aria-label="Прогресс цели"></progress>
    ${compact ? '' : `<p>${shortDate(goal.startDate)} — ${shortDate(goal.endDate)} · старт ${nf(goal.start)}</p>`}
    ${percent == null && goal.metric === 'followers' ? button('Внести замер', 'followers', { value: goal.accountId }) : ''}
  </div>`;
}

function calendar() {
  const state = store.data;
  const cursor = store.calendarDate ?? today();
  const mode = store.calendarMode ?? 'week';
  const [start, end] = dateRange(cursor, mode);
  const items = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const projects = state.projects.filter((row) => row.date === date);
    const tasks = (state.strategy?.confirmed ? state.strategy.tasks : []).filter((row) => row.date === date && !projects.some((project) => project.taskId === row.id));
    const placements = state.publications.filter((row) => row.date === date);
    const scheduled = state.projects.flatMap((project) => (project.placements ?? [])
      .filter((row) => row.date === date).map((row) => ({ project, account: state.accounts.find((acc) => acc.id === row.accountId) })));
    if (mode === 'month' && !projects.length && !tasks.length && !placements.length && !scheduled.length) continue;
    items.push({ date, projects, tasks, placements, scheduled });
  }
  const missed = (state.strategy?.confirmed ? state.strategy.tasks : []).find((row) => row.date < today() &&
    !state.projects.some((project) => project.taskId === row.id));
  return `<section class="card section-card"><div class="section-title"><div><h2>Расписание</h2><p>${shortDate(start)} — ${shortDate(end)} · ${e(state.profile.timezone)}</p></div>
    <div class="calendar-controls"><div class="segmented">
      <button data-action="calendar-mode" data-value="week" class="${mode === 'week' ? 'selected' : ''}">Неделя</button>
      <button data-action="calendar-mode" data-value="month" class="${mode === 'month' ? 'selected' : ''}">Месяц</button></div>
      <button class="icon-btn" data-action="move-calendar" data-value="-1" aria-label="Предыдущий период">${icon('chevron-left')}</button>
      <button class="icon-btn" data-action="move-calendar" data-value="1" aria-label="Следующий период">${icon('chevron-right')}</button></div></div>
    ${missed ? `<div class="notice notice-warm">${icon('calendar-clock')}<span>Пропущена задача «${e(missed.topic)}»</span>${button('Предложить перенос', 'reschedule', { value: missed.id })}</div>` : ''}
    ${items.length ? `<div class="calendar-list">${items.map(({ date, projects, tasks, placements, scheduled }) => `<div class="calendar-row">
      <div class="calendar-day ${date === today() ? 'is-today' : ''}"><strong>${date.slice(-2)}</strong><small>${shortDate(date, { weekday: 'short' })}</small></div>
      <div class="calendar-events">${projects.map((project) =>
        `<div class="schedule-item"><a href="${projectHref(project.id)}">${e(project.topic)}</a>${pill(statusLabel[project.status], 'green')}
          ${project.exports.length ? button('Скачать', 'download-project', { value: project.id, symbol: 'download' }) + button('Подпись', 'copy-caption', { value: project.id, symbol: 'copy' }) : ''}</div>`).join('')}
        ${tasks.map((task) => `<div class="schedule-item"><span>${e(task.topic)}</span>${pill('Запланировано')}${button('Начать', 'start-task', { value: task.id })}</div>`).join('')}
        ${placements.map((row) => `<div class="schedule-item"><a href="${e(row.url)}" target="_blank" rel="noopener">${e(state.accounts.find((acc) => acc.id === row.accountId)?.platform ?? 'Публикация')}</a>${pill('Опубликовано', 'green')}</div>`).join('')}
        ${scheduled.map(({ project, account }) => `<div class="schedule-item"><a href="${projectHref(project.id)}">${e(project.topic)}</a>${pill(account?.platform ?? 'Площадка')}${pill('Запланировано', 'warm')}</div>`).join('')}
        ${projects.length || tasks.length || placements.length || scheduled.length ? '' : '<span class="muted">Свободно</span>'}</div></div>`).join('')}</div>` :
      empty('calendar-days', 'В этом месяце пока нет публикаций.', nav('Открыть план', '#/goals'))}</section>`;
}

function chart(row) {
  if (!row?.points.length) return empty('chart-no-axes-combined', 'Добавьте замеры, чтобы увидеть динамику.');
  const vals = row.points.map((point) => point.count);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const points = vals.map((value, i) => [20 + i * (460 / Math.max(1, vals.length - 1)), 135 - (value - min) / Math.max(1, max - min) * 112]);
  return `<div class="chart"><svg viewBox="0 0 500 155" role="img" aria-label="Динамика числа подписчиков">
    <path d="M20 25H480M20 80H480M20 135H480" stroke="#333333" stroke-dasharray="3 5"/>
    <polyline fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${points.map((point) => point.join(',')).join(' ')}"/>
    ${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="5" fill="#cccccc"><title>${shortDate(row.points[i].date)}: ${nf(vals[i])}</title></circle>`).join('')}
    </svg><div class="flex between muted"><span>${shortDate(row.points[0].date)}</span><span>${shortDate(row.points.at(-1).date)}</span></div></div>`;
}

function reports() {
  const data = store.data;
  const [start, end] = dateRange(store.reportDate ?? today(), store.period);
  const accountId = store.reportAccount ?? '';
  const report = reportFor(data, start, end, accountId);
  const follower = report.followers.find((row) => row.points.length) ?? report.followers[0];
  return `<section class="card section-card" id="reports"><div class="section-title">
    <div><h2>Отчёт</h2><p>${shortDate(start)} — ${shortDate(end)} · ручные замеры</p></div>
    <a class="btn secondary" href="/api/cabinet/report.pdf?start=${start}&end=${end}&account=${e(accountId)}" download>${icon('download')} PDF</a></div>
    <div class="report-filters"><div class="segmented"><button data-action="report-period" data-value="week" class="${store.period === 'week' ? 'selected' : ''}">Неделя</button>
      <button data-action="report-period" data-value="month" class="${store.period === 'month' ? 'selected' : ''}">Месяц</button></div>
      <button class="icon-btn" data-action="move-report" data-value="-1" aria-label="Предыдущий отчёт">${icon('chevron-left')}</button>
      <button class="icon-btn" data-action="move-report" data-value="1" aria-label="Следующий отчёт">${icon('chevron-right')}</button>
      ${select('Площадка', 'report-account', [['', 'Все'], ...data.accounts.map((acc) => [acc.id, acc.platform + ' · ' + acc.name])], accountId)}
      ${button('Замер подписчиков', 'followers', { symbol: 'plus' })}</div>
    <div class="stat-grid report-stats">
      ${[['Ролики / план', report.unique + ' / ' + report.planned], ['Размещения', nf(report.placements)],
        ['Просмотры', nf(report.views)], ['Заявки', nf(report.leads)]].map(([label, amount]) =>
          `<div class="stat-mini"><span>${label}</span><strong>${amount}</strong></div>`).join('')}</div>
    ${report.incomplete ? '<p class="muted">Часть замеров просмотров отсутствует.</p>' : ''}
    <div class="report-split"><div><h3>Подписчики</h3>${chart(follower)}</div>
      <div><h3>По аккаунтам</h3>${report.followers.length ? report.followers.map((row) => `<div class="measurement"><div>
        <strong>${e(row.account.platform)} · ${e(row.account.name)}</strong><small>${nf(row.start)} → ${nf(row.end)} · ${row.measuredAt ? shortDate(row.measuredAt) : 'Нет замера'}</small></div>
        <span>${signed(row.delta)}${row.growth == null ? '' : ' / ' + signed(row.growth) + '%'}</span></div>`).join('') : '<p class="muted">Нет площадок.</p>'}</div></div>
    <h3>Лучшие за первые семь дней</h3>
    ${report.best.length ? report.best.map((row) => `<div class="measurement"><a href="${e(row.url)}" target="_blank" rel="noopener">${e(data.projects.find((project) => project.id === row.projectId)?.topic ?? 'Ролик')}</a><strong>${nf(row.weekViews)} просмотров</strong></div>`).join('') :
      '<p class="muted">Нет сопоставимых семидневных замеров.</p>'}
    <div class="notice">${icon('sparkles')} <span>${report.best.length ? 'Проверьте другой первый кадр у следующего ролика и сравните первые семь дней.' : 'Для эксперимента снимите два ролика об одной услуге с разными первыми кадрами.'}</span>
      ${nav('Обсудить с продюсером', '#/producer')}</div>
    </section>`;
}

function publications() {
  const state = store.data;
  return `<section class="card section-card"><div class="section-title"><div><h2>Публикации</h2><p>Добавьте ссылку и замеры на 1-й и 7-й день.</p></div>
    ${button('Добавить', 'publication', { symbol: 'plus', variant: 'secondary' })}</div>
    ${state.publications.length ? state.publications.slice().sort((a, b) => b.date.localeCompare(a.date)).map((row) => {
      const account = state.accounts.find((acc) => acc.id === row.accountId);
      const project = state.projects.find((item) => item.id === row.projectId);
      const last = row.samples.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
      return `<div class="publication-row"><div><a href="${e(row.url)}" target="_blank" rel="noopener">${e(project?.topic ?? 'Ролик')} ${icon('arrow-up-right')}</a>
        <small>${e(account?.platform)} · ${shortDate(row.date)} · ${last ? 'Замер ' + shortDate(last.date) : 'Нет данных'}</small>
        ${row.samples.length ? `<details><summary>История замеров</summary>${row.samples.slice().sort((a, b) => b.date.localeCompare(a.date)).map((sample) =>
          `<div class="measurement"><span>${shortDate(sample.date)} · ${nf(sample.views)} просм.</span>${button('Исправить', 'sample', { value: row.id + ':' + sample.date })}</div>`).join('')}</details>` : ''}
        </div><div class="flex wrap">${button('Замер', 'sample', { value: row.id })}${button('Заявка', 'lead', { value: row.id })}
        <button class="icon-btn" data-action="delete-publication" data-value="${row.id}" aria-label="Удалить публикацию">${icon('trash-2')}</button></div></div>`;
    }).join('') : empty('send', 'Публикаций пока нет. Ссылка потребуется после размещения ролика.')}</section>`;
}

export function overview() {
  const state = store.data;
  const action = nextAction();
  const recentFollowers = state.followers.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const rows = state.followers.filter((row) => row.accountId === recentFollowers?.accountId)
    .sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="dashboard-grid"><section class="daily"><div><p class="eyebrow label-line"><span></span> Следующий шаг</p>
    <h2>${e(action.title)}</h2><p>${e(action.text)}</p>${action.action}</div><div class="daily-mark" aria-hidden="true">${icon('clapperboard')}</div></section>
    <section class="card side-card"><div class="side-card-icon">${icon('target')}</div><h2>Активная цель</h2>${goalSummary(state.goals.find((goal) => goal.endDate >= today()), true)}</section>
    <div class="stat-grid over-stats">
      <article class="card stat"><span>${icon('users')} Подписчики</span><strong>${recentFollowers ? nf(recentFollowers.count) : '—'}</strong>
        <small>${rows[1] ? signed(rows[0].count - rows[1].count) + ' · ' : ''}${recentFollowers ? 'Замер ' + shortDate(recentFollowers.date) : 'Нет замера'}</small></article>
      <article class="card stat"><span>${icon('clapperboard')} Черновики</span><strong>${state.projects.filter((row) => row.status !== 'ready').length}</strong><small><a href="#/videos">Открыть проекты</a></small></article>
      <article class="card stat"><span>${icon('send')} Размещения</span><strong>${state.publications.length}</strong><small>Роликов: ${new Set(state.publications.map((row) => row.projectId)).size}</small></article>
    </div></div>${calendar()}${publications()}${reports()}`;
}

export function goalsScreen() {
  const state = store.data;
  const plan = state.strategyDraft ?? state.strategy;
  return `<section class="card section-card"><div class="section-title"><div><h2>Показатели бизнеса</h2><p>Сравнивайте текущий результат с целью.</p></div>
    <div class="flex wrap">${button('Предложить цель', 'suggest-goal', { symbol: 'sparkles' })}${button('Добавить цель', 'goal', { variant: 'primary', symbol: 'plus' })}</div></div>
    ${state.goals.length ? `<div class="goal-grid">${state.goals.map((goal) => `<div class="goal-tile">${goalSummary(goal)}</div>`).join('')}</div>` :
      empty('target', 'Попробуйте поставить цель на четыре недели.')}</section>
  <section class="card section-card"><div class="section-title"><div><h2>Стратегия на 30 дней</h2><p>${plan ? 'С ' + shortDate(plan.start) + ' · ' + plan.frequency + ' в неделю' : 'Составьте план из трёх рубрик.'}</p></div>
    <div class="flex wrap">${plan ? pill(plan.confirmed ? 'Утверждена' : 'Черновик', plan.confirmed ? 'green' : 'warm') : ''}
      ${button(plan ? 'Предложить заново' : 'Предложить план', 'strategy', { symbol: 'sparkles' })}
      ${plan && !plan.confirmed ? button('Утвердить', 'confirm-strategy', { value: plan.id, variant: 'primary', symbol: 'check' }) : ''}</div></div>
    ${plan?.warning ? `<div class="notice notice-warm">${icon('info')} ${e(plan.warning)}</div>` : ''}
    ${plan ? `<div class="pillar-grid">${plan.pillars.map((row, i) => `<article class="pillar"><span class="pillar-icon">${icon(['eye', 'message-circle', 'sparkles'][i])}</span>
      <h3>${e(row.title)}</h3><p>${e(row.idea)}</p><small>${e(row.action)}</small></article>`).join('')}</div>
    <h3 class="subheading">Публикации по неделям</h3><div class="plan-weeks">${[0, 1, 2, 3].map((week) => {
      const start = addDays(plan.start, week * 7);
      const end = addDays(start, 6);
      return `<details ${week === 0 ? 'open' : ''}><summary>Неделя ${week + 1}<span>${shortDate(start)} — ${shortDate(end)}</span>${icon('chevron-down')}</summary>
        ${plan.tasks.filter((task) => task.date >= start && task.date <= end).map((task) => `<div class="strategy-item"><div>
          <strong>${e(task.topic)}</strong><small>${shortDate(task.date)} · съёмка ${shortDate(task.shootDate)} · ${e(task.pillar)}</small></div>
          ${button('Изменить', 'edit-task', { value: plan.id + ':' + task.id })}</div>`).join('') || '<p class="muted">Публикаций не запланировано.</p>'}</details>`;
    }).join('')}</div>` : ''}</section>`;
}

export function settings() {
  const state = store.data;
  return `<section class="card section-card"><div class="section-title"><div><h2>Профиль и бизнес</h2></div>${pill(store.owner.email)}</div>${profileForm()}</section>
    <section class="card section-card"><div class="section-title"><div><h2>Аккаунты площадок</h2></div>${button('Добавить аккаунт', 'account', { symbol: 'plus' })}</div>
    ${state.accounts.map((row) => `<div class="measurement"><div><strong>${e(row.platform)}</strong><small>${e(row.name)}</small></div>
      ${row.archived ? pill('Архив') : button('Убрать', 'archive-account', { value: row.id })}</div>`).join('') ||
      empty('at-sign', 'Подключённых аккаунтов пока нет.')}</section>
    <section class="card section-card"><div class="section-title"><div><h2>Учётная запись</h2><p>При удалении пропадёт доступ к вашим проектам и файлам.</p></div>
    <div class="flex wrap">${button('Выйти', 'logout', { symbol: 'log-out' })}${button('Удалить аккаунт', 'delete-owner', { variant: 'danger' })}</div></div></section>`;
}

export function planScreen() {
  const p = store.data;
  const used = p.exportsUsed;
  return `<section class="card section-card"><div class="section-title"><div><h2>Пилот · 0 ₽</h2><p>Разовый пробный доступ без автоматического продления.</p></div>${pill('Активен', 'green')}</div>
      <div class="quota-grid">${[['Сценарии', p.scenariosUsed, pilot.scenarios], ['Монтажи', used, pilot.exports]].map(([label, count, limit]) => `<div class="quota">
        <strong>${label}</strong><div><b>${count}</b> / ${limit}</div><progress max="${limit}" value="${Math.min(count, limit)}" aria-label="${label}"></progress>
        <p>Осталось ${Math.max(0, limit - count)}</p></div>`).join('')}</div>
      ${p.profile.desiredPlan !== 'pilot' ? `<p class="muted">Ваш выбор сохранён. План «${e(({ solo: 'Автор', studio: 'Студия' })[p.profile.desiredPlan])}» скоро станет доступен.</p>` : ''}
    </section>${pricing(true)}`;
}

export function producerScreen() {
  const chats = store.data.chats;
  const chat = chats.find((row) => row.id === store.chat) ?? chats[0];
  const starter = ['Что снять сегодня?', 'Разбери неделю', 'Предложи три сценария'];
  return `<div class="chat-layout"><section class="card chat-list"><div class="section-title"><h2>Диалоги</h2>
      <button class="icon-btn" data-action="new-chat" aria-label="Новый чат">${icon('plus')}</button></div>
    ${chats.map((row) => `<button type="button" class="chat-link ${chat?.id === row.id ? 'chosen' : ''}" data-action="select-chat" data-value="${row.id}">${icon('message-circle')} ${e(row.title)}</button>`).join('') || '<p class="muted">Нет диалогов</p>'}</section>
    <section class="card chat-main"><div class="chat-header"><span class="side-card-icon">${icon('sparkles')}</span><div><h2>ИИ-продюсер</h2><p>Помощник по коротким видео</p></div></div>
    <div class="chat-messages">
    ${chat?.messages.length ? chat.messages.map((row) => `<div class="message ${row.role}"><div>${e(row.text)}</div>
      ${row.links?.length ? `<div class="message-links">${row.links.filter((id) => store.data.projects.some((project) => project.id === id)).map((id) =>
        nav(store.data.projects.find((p) => p.id === id).topic, projectHref(id), 'secondary', 'arrow-up-right')).join('')}</div>` : ''}
      ${row.suggestion ? `<div class="suggestion"><strong>Черновики на неделю</strong><ol>${row.suggestion.drafts.map((draft) =>
        `<li>${shortDate(draft.date)} · ${e(draft.topic)}</li>`).join('')}</ol>
        ${row.suggestion.status === 'pending' ? `<div class="flex wrap">${button('Применить', 'apply-suggestion', { value: chat.id + ':' + row.suggestion.id, variant: 'primary' })}
        ${button('Отклонить', 'reject-suggestion', { value: chat.id + ':' + row.suggestion.id })}</div>` : pill(row.suggestion.status === 'applied' ? 'Применено' : 'Отклонено', 'green')}</div>` : ''}
      </div>`).join('') : `<div class="chat-start">${icon('sparkles')}<h3>Что подготовим?</h3><p>Начните с задачи, отчёта или идеи для нового ролика.</p>
        <div class="flex wrap">${starter.map((text) => button(text, 'quick-chat', { value: text })).join('')}</div></div>`}
    </div><form id="chat-form" class="chat-form"><label class="sr-only" for="chat-message">Ваш вопрос</label>
      <input id="chat-message" name="text" maxlength="1600" placeholder="Например, что снять для кофейни?" required><button class="btn primary" aria-label="Отправить" type="submit">${icon('arrow-up')}</button></form></section></div>`;
}
