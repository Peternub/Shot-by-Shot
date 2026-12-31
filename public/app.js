import { addDays, metrics, platforms, sections } from '/shared/domain.js';
import { mountSlides } from './slides.js';
import { landing } from './landing.js';
import { demoActions, demoNiche, mountDemo } from './demo.js';
import { goalsScreen, overview, planScreen, producerScreen, onboarding, settings, shell } from './screens.js';
import { sceneFields, videoProject, videos } from './videos.js';
import {
  activeAccounts, api, button, cabinet, currentProject, e, field, icon, projectHref,
  select, shortDate, store, submit, textarea, toast, today
} from './ui.js';

const root = document.querySelector('#app');
const dialog = document.querySelector('#modal');
const screens = { overview, goals: goalsScreen, videos, producer: producerScreen, settings, plan: planScreen };
const videoSteps = ['script', 'shoot', 'edit', 'export'];
let recorder;
let slides;

function parseRoute() {
  const match = location.hash.match(/^#\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/);
  const section = match?.[1];
  store.section = sections.some(([id]) => id === section) ? section : 'overview';
  const projectId = store.section === 'videos' ? match?.[2] ?? null : null;
  if (store.project !== projectId) {
    store.idea = 0;
    store.activeVersion = null;
  }
  store.project = projectId;
  const project = currentProject();
  const defaultStep = { ready: 'export', edit: 'edit', shoot: 'shoot' }[project?.status] ?? 'script';
  store.videoTab = videoSteps.includes(match?.[3]) ? match[3] : defaultStep;
  return Boolean(match);
}

function show() {
  slides?.destroy();
  slides = null;
  const privateRoute = parseRoute();
  if (!store.owner || !privateRoute) {
    root.innerHTML = landing();
    void mountDemo();
    slides = mountSlides(root.querySelector(".landing"));
    return;
  }
  root.querySelector(".gate-world")?.remove();
  void mountDemo();
  if (!store.data.profile) {
    root.innerHTML = onboarding();
    return;
  }
  const screen = store.section === 'videos' && store.project ? videoProject(currentProject()) : screens[store.section]();
  root.innerHTML = shell(screen);
  const preview = document.querySelector('#export-preview');
  if (preview) {
    const project = store.project;
    void fileLink(project, preview.dataset.version, preview.dataset.type).then((url) => {
      if (preview.isConnected) preview.src = url;
    }).catch((error) => toast(error.message, true));
    void fileLink(project, preview.dataset.version, preview.dataset.type === 'preview' ? 'preview-cover' : 'cover').then((url) => {
      if (preview.isConnected) preview.poster = url;
    }).catch(() => undefined);
  }
  const chat = root.querySelector('.chat-messages');
  if (chat?.querySelector('.message')) chat.scrollTop = chat.scrollHeight;
}

function navigate(hash) {
  if (location.hash === hash) show();
  else location.hash = hash;
}

function modal(title, content) {
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="modal-title">${e(title)}</h2>
    <button type="button" class="icon-btn" data-action="close" aria-label="Закрыть">${icon('x')}</button></div>${content}`;
  if (!dialog.open) dialog.showModal();
}

function formModal(title, form, body, label, options = '') {
  modal(title, `<form id="${form}" class="form-stack">${body}
    <div class="form-actions">${options}${submit(label)}</div><p class="form-error" role="alert" hidden></p></form>`);
}

function errorIn(form, error) {
  const target = form?.querySelector('.form-error');
  if (target) {
    target.textContent = error.message;
    target.hidden = false;
  } else toast(error.message, true);
}

function showAuth() {
  const auth = store.auth;
  if (auth.step === 'email') {
    formModal(auth.signup ? 'Начните первый ролик' : 'Войти в кабинет', 'email-form',
      '<p class="muted">Укажите почту. Мы отправим шестизначный код для входа.</p>' +
      field('Электронная почта', 'email', auth.email, {
        type: 'email', placeholder: 'name@example.com', extra: 'autocomplete="email" autofocus'
      }), 'Получить код');
    return;
  }
  formModal('Введите код из письма', 'verify-form',
    `<p class="muted">Код отправлен на <strong>${e(auth.email)}</strong>. Он действует 10 минут.</p>
    ${auth.devCode ? '<div class="notice">Локальный код для проверки: <strong>' + auth.devCode + '</strong></div>' : ''}
    ${field('Код', 'code', '', { placeholder: '000000', extra: 'autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autofocus' })}
    <div class="flex wrap">${button('Изменить почту', 'auth-back', { variant: 'text-btn' })}${button('Отправить код снова', 'resend', { variant: 'text-btn' })}</div>`,
    'Войти');
}

const accountOptions = (includeAll = false) => [
  ...(includeAll ? [['', 'Все площадки']] : []),
  ...activeAccounts().map((row) => [row.id, row.platform + ' · ' + row.name])
];

function goalForm(suggested = false) {
  const p = store.data.profile;
  const hint = suggested ? '<p class="muted">Предложение учитывает частоту публикаций из анкеты.</p>' : '';
  formModal(suggested ? 'Предложение по цели' : 'Новая цель', 'goal-form', hint + `<div class="form-grid">
    ${select('Показатель', 'metric', Object.entries(metrics), suggested ? 'videos' : 'followers')}
    ${select('Аккаунт', 'accountId', accountOptions(true))}
    ${field('Начало периода', 'startDate', today(), { type: 'date' })}
    ${field('Конец периода', 'endDate', addDays(today(), 27), { type: 'date' })}
    ${field('Исходное значение', 'start', suggested ? 0 : '', { type: 'number', extra: 'min="0"', required: !suggested })}
    ${field('Целевое значение', 'target', suggested ? p.frequency * 4 : '', { type: 'number', extra: 'min="1"' })}
    </div>`, suggested ? 'Принять цель' : 'Сохранить цель');
}

function scheduleForm() {
  const project = currentProject();
  if (!project || !activeAccounts().length) return toast('Добавьте аккаунт площадки в настройках.', true);
  const rows = project.placements ?? [];
  const items = rows.map((row) => {
    const account = store.data.accounts.find((acc) => acc.id === row.accountId);
    return `<div class="measurement"><span>${e(account?.platform)} · ${shortDate(row.date)}</span>
      ${button('Убрать', 'unschedule', { value: row.accountId })}</div>`;
  }).join('');
  formModal('Запланировать публикацию', 'schedule-form',
    select('Площадка', 'accountId', accountOptions(), rows[0]?.accountId) +
    field('Дата публикации', 'date', rows[0]?.date ?? project.date ?? today(), { type: 'date' }) +
    items, 'Сохранить дату');
}

function publicationForm(projectId) {
  const projects = store.data.projects.filter((row) => row.exports.length);
  if (!projects.length) return toast('Сначала соберите готовый ролик.', true);
  if (!activeAccounts().length) {
    return modal('Добавьте аккаунт площадки', '<p class="muted">В настройках укажите площадку, где вышел ролик.</p>' +
      button('Добавить аккаунт', 'account', { variant: 'primary', symbol: 'plus' }));
  }
  formModal('Добавить публикацию', 'publication-form', `<div class="form-grid">
    ${select('Ролик', 'projectId', projects.map((row) => [row.id, row.topic]), projectId)}
    ${select('Площадка', 'accountId', accountOptions())}
    ${field('Дата публикации', 'date', today(), { type: 'date' })}
    </div>${field('Ссылка на публикацию', 'url', '', { type: 'url', placeholder: 'https://' })}`, 'Сохранить');
}

function sampleForm(value) {
  const [id, at] = value.split(':');
  const row = store.data.publications.find((item) => item.id === id);
  const stamp = at || today();
  const sample = row.samples.find((item) => item.date === stamp);
  formModal('Замер публикации', 'sample-form',
    `<input type="hidden" name="id" value="${id}">
    ${field('Дата замера', 'date', stamp, { type: 'date', extra: 'min="' + row.date + '"' })}
    <div class="form-grid">
    ${field('Просмотры', 'views', sample?.views, { type: 'number', required: false, extra: 'min="0"' })}
    ${field('Реакции', 'reactions', sample?.reactions, { type: 'number', required: false, extra: 'min="0"' })}
    ${field('Удержание, %', 'retention', sample?.retention, { type: 'number', required: false, extra: 'min="0" max="100"' })}</div>`, 'Сохранить замер');
}

function followersForm(accountId) {
  if (!activeAccounts().length) return toast('Добавьте аккаунт площадки в настройках.', true);
  const existing = store.data.followers.find((item) => item.accountId === accountId && item.date === today());
  formModal('Замер подписчиков', 'followers-form', `<div class="form-grid">
    ${select('Аккаунт', 'accountId', accountOptions(), accountId)}
    ${field('Дата замера', 'date', today(), { type: 'date' })}
    ${field('Подписчики', 'count', existing?.count, { type: 'number', extra: 'min="0"' })}</div>`, 'Сохранить замер');
}

function taskForm(value, reschedule = false) {
  const [id, taskId] = reschedule ? [store.data.strategy.id, value] : value.split(':');
  const plan = [store.data.strategy, store.data.strategyDraft].find((item) => item?.id === id);
  const task = plan.tasks.find((item) => item.id === taskId);
  let date = reschedule ? today() : task.date;
  if (reschedule) while (plan.tasks.some((item) => item.id !== task.id && item.date === date)) date = addDays(date, 1);
  formModal(reschedule ? 'Подтвердите перенос' : 'Изменить задачу', 'task-form',
    `<input type="hidden" name="plan" value="${id}"><input type="hidden" name="task" value="${taskId}">
    ${field('Тема', 'topic', task.topic)}${field('Дата публикации', 'date', date, { type: 'date' })}`, 'Сохранить');
}

function sceneForm(sceneId) {
  const scene = currentProject().scenes.find((item) => item.id === sceneId);
  formModal('Правка сцены', 'scene-form', `<input type="hidden" name="id" value="${scene.id}">${sceneFields(scene)}`, 'Сохранить',
    button('Заменить задание', 'replace-scene', { value: scene.id, disabled: scene.locked }) +
    button('Удалить сцену', 'delete-scene', { value: scene.id, variant: 'danger', disabled: scene.locked }));
}

function confirm(title, message, action, value) {
  modal(title, `<p>${e(message)}</p><div class="form-actions">${button('Отмена', 'close')}
    ${button('Удалить', action, { value, variant: 'danger' })}</div>`);
}

async function change(path, method = 'POST', body = {}, redraw = true) {
  store.data = await cabinet(path, method, body);
  if (redraw) show();
  return store.data;
}

const projectPath = (path = '') => '/projects/' + store.project + path;
async function fileLink(project, id, type) {
  const payload = await cabinet('/projects/' + project + '/files/' + id + '/' + type + '/link');
  return payload.url;
}

async function fileAction(project, id, type, download) {
  const url = await fileLink(project, id, type);
  const anchor = document.createElement('a');
  anchor.href = url + (download ? '&download=1' : '');
  if (download) anchor.download = '';
  else {
    anchor.target = '_blank';
    anchor.rel = 'noopener';
  }
  anchor.click();
}

async function chatMessage(text) {
  let chat = store.data.chats.find((row) => row.id === store.chat) ?? store.data.chats[0];
  if (!chat) {
    const result = await cabinet('/producer/chats', 'POST');
    store.data = result.state;
    store.chat = result.id;
    chat = { id: result.id };
  }
  await change('/producer/chats/' + chat.id + '/messages', 'POST', { text });
}

function uploadProgress(project, message) {
  store.pendingUploads.set(project, { message });
  const element = document.querySelector('#upload-status');
  if (element && store.project === project) element.textContent = message;
  else if (store.project === project) show();
}

async function doUpload(project, file, purpose, sceneId) {
  if (store.pendingUploads.has(project)) throw new Error('В этом проекте уже загружается файл.');
  const route = '/projects/' + project + '/uploads';
  const name = file.name.endsWith('.webm') && file.type.startsWith('audio/') ? file.name.replace(/\.webm$/, '.weba') : file.name;
  uploadProgress(project, 'Подготавливаем ' + name);
  try {
    const task = await cabinet(route, 'POST', {
      name, size: file.size, purpose, sceneId, key: [name, file.size, file.lastModified].join(':')
    });
    let cursor = task.offset;
    let retries = 0;
    while (cursor < file.size) {
      const expected = Math.min(file.size, cursor + task.chunkSize);
      try {
        const part = await api('/cabinet' + route + '/' + task.id, {
          method: 'PUT', headers: { 'Upload-Offset': cursor, 'Content-Type': 'application/octet-stream' },
          body: file.slice(cursor, expected)
        });
        cursor = part.offset;
        retries = 0;
      } catch (error) {
        if (error.status === 409 && Number.isInteger(error.offset)) cursor = error.offset;
        else if (retries++ >= 2 || (error.status && error.status < 500)) throw error;
        else await new Promise((resolve) => setTimeout(resolve, 600));
      }
      uploadProgress(project, name + ' · ' + Math.floor(cursor / file.size * 100) + '%');
    }
    uploadProgress(project, 'Проверяем ' + name);
    store.data = await cabinet(route + '/' + task.id + '/finish', 'POST');
    if (purpose === 'note' && store.data.profile.aiConsent) {
      try { store.data = await cabinet(route + '/' + task.id + '/transcribe', 'POST'); }
      catch (error) { toast(error.message, true); }
    } else toast('Файл сохранён');
  } finally {
    store.pendingUploads.delete(project);
    show();
  }
}

async function recordNote() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== 'function') {
    throw new Error('Браузер не поддерживает запись. Загрузите аудиофайл.');
  }
  if (recorder) return;
  const projectId = store.project;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks = [];
  recorder = new MediaRecorder(stream);
  const active = recorder;
  const stop = setTimeout(() => { if (active.state === 'recording') active.stop(); }, 60000);
  active.addEventListener('dataavailable', (event) => chunks.push(event.data));
  active.addEventListener('stop', () => {
    clearTimeout(stop);
    stream.getTracks().forEach((track) => track.stop());
    recorder = null;
    dialog.close();
    if (!chunks.some((chunk) => chunk.size)) return;
    const type = active.mimeType.split(';')[0];
    const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'weba';
    void doUpload(projectId, new File(chunks, 'Голосовая заметка.' + extension, { type }), 'note', '').catch((err) => toast(err.message, true));
  });
  active.start();
  modal('Запись заметки', '<p>Расскажите, что хотите снять. Запись остановится через минуту.</p>' +
    button('Завершить запись', 'stop-note', { variant: 'primary', symbol: 'square' }));
}

function saveEdit(form, redraw) {
  const fields = Object.fromEntries(new FormData(form));
  return change(projectPath('/edit'), 'PATCH', { ...fields, musicId: fields.musicId || null }, redraw);
}

function questionStep(form, direction) {
  const groups = [...form.querySelectorAll('fieldset')];
  const index = groups.findIndex((group) => !group.hidden);
  if (direction > 0) {
    for (const input of groups[index].elements) {
      if (!input.reportValidity()) return false;
      if (input.required && !input.value.trim()) {
        input.focus();
        toast('Заполните поле', true);
        return false;
      }
    }
  }
  const next = index + direction;
  if (next === groups.length) return true;
  if (!groups[next]) return false;
  groups[index].hidden = true;
  groups[next].hidden = false;
  form.querySelector('progress').value = next + 1;
  form.querySelector('#question-count').textContent = 'Шаг ' + (next + 1) + ' из ' + groups.length;
  form.querySelector('[data-action="previous-question"]').hidden = next === 0;
  form.querySelector('[type="submit"] span').textContent = next === groups.length - 1 ? 'Открыть обзор' : 'Далее';
  groups[next].elements[0].focus({ preventScroll: true });
  form.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  return false;
}

const actions = {
  'previous-question': () => questionStep(document.querySelector('[data-onboarding]'), -1),
  close: () => dialog.close(),
  menu: () => { store.menu = !store.menu; show(); },
  'no-op': () => undefined,
  login: () => { store.auth.step = 'email'; store.auth.signup = false; showAuth(); },
  signup: () => actions['signup-plan']('pilot'),
  'signup-plan': (value) => {
    Object.assign(store.auth, { step: 'email', signup: true, niche: demoNiche(), desiredPlan: value });
    sessionStorage.setItem('mc-intent', JSON.stringify({ niche: store.auth.niche, desiredPlan: value }));
    showAuth();
  },
  'auth-back': () => { store.auth.step = 'email'; showAuth(); },
  resend: async () => {
    const answer = await api('/auth/code', { method: 'POST', body: { email: store.auth.email } });
    store.auth.devCode = answer.devCode;
    showAuth();
    toast('Новый код отправлен');
  },
  ...demoActions,
  logout: async () => {
    await api('/auth/logout', { method: 'POST' });
    Object.assign(store, { owner: null, data: null, project: null, chat: null, menu: false });
    navigate('#top');
  },
  goal: () => goalForm(),
  'suggest-goal': () => goalForm(true),
  strategy: () => change('/strategy'),
  'confirm-strategy': (value) => change('/strategy/' + value + '/confirm'),
  'edit-task': (value) => taskForm(value),
  reschedule: (value) => taskForm(value, true),
  'start-task': async (value) => {
    await change('/projects', 'POST', { taskId: value }, false);
    navigate(projectHref(store.data.projects.find((item) => item.taskId === value).id));
  },
  'new-project': () => formModal('Новый ролик', 'project-form',
    field('Тема ролика', 'topic', '', { placeholder: 'Например, как мы готовим фильтр-кофе', extra: 'maxlength="220"' }) +
    field('Плановая дата публикации', 'date', '', { type: 'date', required: false }) +
    '<p class="muted">На следующем шаге можно добавить голосовую заметку.</p>', 'Создать черновик'),
  account: () => formModal('Аккаунт площадки', 'account-form',
    select('Площадка', 'platform', platforms) + field('Название или имя аккаунта', 'name'), 'Добавить аккаунт'),
  'archive-account': (value) => change('/accounts/' + value, 'DELETE'),
  publication: publicationForm,
  schedule: scheduleForm,
  unschedule: async (accountId) => {
    await change(projectPath('/schedule/' + accountId), 'DELETE');
    scheduleForm();
  },
  sample: sampleForm,
  followers: followersForm,
  lead: (value) => formModal('Привязать заявку', 'lead-form', `<input type="hidden" name="id" value="${value}">
    ${field('Уникальный номер заявки', 'code', '', { placeholder: 'Например, 057' })}
    ${field('Дата обращения', 'date', today(), { type: 'date' })}`, 'Сохранить заявку'),
  'delete-publication': (value) => confirm('Удалить публикацию', 'Связанные замеры и заявки будут удалены.', 'confirm-delete-publication', value),
  'confirm-delete-publication': async (value) => { await change('/publications/' + value, 'DELETE'); dialog.close(); },
  'calendar-mode': (value) => { store.calendarMode = value; show(); },
  'report-period': (value) => { store.period = value; show(); },
  'move-calendar': (value) => shiftPeriod('calendarDate', store.calendarMode, Number(value)),
  'move-report': (value) => shiftPeriod('reportDate', store.period, Number(value)),
  'pick-idea': (value) => { store.idea = Number(value); show(); },
  'edit-scene': sceneForm,
  'replace-scene': async (value) => { await change(projectPath('/scenes/' + value), 'PATCH', { replace: true }); sceneForm(value); },
  'delete-scene': async (value) => { await change(projectPath('/scenes/' + value), 'DELETE'); dialog.close(); },
  'move-scene-up': (value) => change(projectPath('/scenes/' + value), 'PATCH', { direction: 'up' }),
  'move-scene-down': (value) => change(projectPath('/scenes/' + value), 'PATCH', { direction: 'down' }),
  'select-take': (value) => {
    const [sceneId, assetId] = value.split(':');
    const asset = currentProject().assets.find((row) => row.id === assetId);
    return change(projectPath('/scenes/' + sceneId), 'PATCH', { [asset.kind === 'audio' ? 'audioId' : 'assetId']: assetId });
  },
  'delete-asset': (value) => change(projectPath('/uploads/' + value), 'DELETE'),
  transcribe: (value) => change(projectPath('/uploads/' + value + '/transcribe')),
  'record-note': recordNote,
  'stop-note': () => { if (recorder?.state === 'recording') recorder.stop(); },
  'open-file': (value) => fileAction(store.project, ...value.split(':'), false),
  'download-file': (value) => fileAction(store.project, ...value.split(':'), true),
  'download-project': (id) => fileAction(id, store.data.projects.find((row) => row.id === id).exports.at(-1).id, 'video', true),
  'copy-caption': async (id) => {
    const project = store.data.projects.find((row) => row.id === id);
    try {
      await navigator.clipboard.writeText(project.caption);
      toast('Подпись скопирована');
    } catch { modal('Подпись к публикации', textarea('Подпись', 'caption-copy', project.caption, false)); }
  },
  render: async () => {
    const form = document.querySelector('#edit-form');
    if (form && !form.reportValidity()) return;
    if (form) await saveEdit(form, false);
    const data = await change(projectPath('/render'), 'POST', { preview: true });
    const project = data.projects.find((item) => item.id === store.project);
    if (project?.job?.status === 'ready') navigate(projectHref(project.id) + '/export');
    else toast('Монтаж добавлен в очередь');
  },
  'confirm-export': async (id) => {
    const project = store.project;
    await change(projectPath('/confirm-export/' + id), 'POST', {}, false);
    store.activeVersion = id;
    show();
    await fileAction(project, id, 'video', true);
  },
  'delete-project': () => confirm('Удалить проект', 'Доступ к роликам, исходникам и связанным публикациям будет закрыт.', 'confirm-delete-project', store.project),
  'confirm-delete-project': async (id) => { await change('/projects/' + id, 'DELETE', {}, false); dialog.close(); navigate('#/videos'); },
  'delete-owner': () => formModal('Удалить аккаунт', 'delete-owner-form',
    '<p class="muted">Чтобы закрыть доступ и удалить рабочие файлы, подтвердите действие.</p>' + field('Введите УДАЛИТЬ', 'confirmation'), 'Удалить аккаунт'),
  'new-chat': async () => {
    const result = await cabinet('/producer/chats', 'POST');
    store.chat = result.id;
    store.data = result.state;
    show();
  },
  'select-chat': (value) => { store.chat = value; show(); },
  'quick-chat': chatMessage,
  'apply-suggestion': (value) => decide(value, 'apply'),
  'reject-suggestion': (value) => decide(value, 'reject')
};

function shiftPeriod(key, mode, amount) {
  const current = store[key] ?? today();
  if (mode === 'month') {
    const d = new Date(current.slice(0, 7) + '-01T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + amount);
    store[key] = d.toISOString().slice(0, 10);
  } else store[key] = addDays(current, 7 * amount);
  show();
}

function decide(value, action) {
  const [chat, suggestion] = value.split(':');
  return change('/producer/chats/' + chat + '/suggestions/' + suggestion, 'POST', { action });
}

async function submitForm(form) {
  const data = new FormData(form);
  const body = Object.fromEntries(data);
  switch (form.getAttribute('id')) {
    case 'email-form': {
      const result = await api('/auth/code', { method: 'POST', body });
      Object.assign(store.auth, { email: body.email.trim(), devCode: result.devCode, step: 'code' });
      showAuth();
      return;
    }
    case 'verify-form': {
      const result = await api('/auth/verify', { method: 'POST', body: { ...body, email: store.auth.email } });
      Object.assign(store, { owner: result.owner, data: result.state });
      dialog.close();
      if (!location.hash.startsWith('#/')) navigate('#/overview');
      else show();
      return;
    }
    case 'profile-form': {
      const firstProfile = !store.data.profile;
      if (firstProfile && !questionStep(form, 1)) return;
      await change('/profile', 'PUT', {
        ...body,
        ...(firstProfile ? {
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, days: [0, 2, 4], frequency: 3, minutes: 45
        } : { days: data.getAll('days') }),
        noFace: data.has('noFace'), aiConsent: data.has('aiConsent'), reminders: firstProfile || data.has('reminders'),
        desiredPlan: store.data.profile?.desiredPlan ?? store.auth.desiredPlan
      });
      if (firstProfile) window.scrollTo({ top: 0, behavior: 'instant' });
      sessionStorage.removeItem('mc-intent');
      toast('Настройки сохранены');
      return;
    }
    case 'project-form': {
      await change('/projects', 'POST', body, false);
      dialog.close();
      navigate(projectHref(store.data.projects[0].id));
      return;
    }
    case 'goal-form': await change('/goals', 'POST', body); break;
    case 'account-form': await change('/accounts', 'POST', body); break;
    case 'schedule-form': await change(projectPath('/schedule'), 'PUT', body); break;
    case 'publication-form': await change('/publications', 'POST', body); break;
    case 'followers-form': await change('/followers', 'PUT', body); break;
    case 'sample-form': await change('/publications/' + body.id + '/sample', 'PUT', body); break;
    case 'lead-form': await change('/publications/' + body.id + '/leads', 'POST', body); break;
    case 'task-form': await change('/strategy/' + body.plan + '/tasks/' + body.task, 'PATCH', body); break;
    case 'ideas-form': await change(projectPath('/ideas'), 'POST', body); return;
    case 'script-form': await change(projectPath('/script'), 'POST', { ...body, idea: store.idea }); return;
    case 'scene-form': await change(projectPath('/scenes/' + body.id), 'PATCH', { ...body, locked: data.has('locked'), speech: data.has('speech'), autoSpeech: data.has('autoSpeech') }); break;
    case 'edit-form': await saveEdit(form, true); toast('Правки сохранены'); return;
    case 'chat-form': await chatMessage(body.text); return;
    case 'delete-owner-form':
      await cabinet('/owner', 'DELETE', body);
      dialog.close();
      await actions.logout();
      return;
    default: return;
  }
  dialog.close();
}

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-action]');
  const action = actions[trigger?.dataset.action];
  if (!action || trigger.disabled) return;
  trigger.disabled = true;
  Promise.resolve().then(() => action(trigger.dataset.value)).catch((error) => {
    errorIn(trigger.closest('form') || dialog.querySelector('form'), error);
  }).finally(() => { if (trigger.isConnected) trigger.disabled = false; });
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const buttons = [...form.querySelectorAll('button[type="submit"]')];
  if (buttons.some((item) => item.disabled)) return;
  buttons.forEach((item) => { item.disabled = true; });
  void submitForm(form).catch((error) => errorIn(form, error)).finally(() => {
    buttons.forEach((item) => { item.disabled = false; });
  });
});

document.addEventListener('change', (event) => {
  const target = event.target;
  if (target.dataset.upload && target.files?.[0]) {
    const file = target.files[0];
    target.value = '';
    void doUpload(store.project, file, target.dataset.upload, target.dataset.scene).catch((error) => toast(error.message, true));
  }
  if (target.name === 'export-version') { store.activeVersion = target.value; show(); }
  if (target.name === 'report-account') { store.reportAccount = target.value; show(); }
  if (target.name === 'metric') {
    const initial = target.form.elements.start;
    initial.required = target.value === 'followers';
    initial.disabled = target.value !== 'followers';
    if (initial.disabled) initial.value = 0;
  }
  if (target.name === 'accountId' && target.form.getAttribute('id') === 'followers-form') {
    const match = store.data.followers.find((row) => row.accountId === target.value && row.date === target.form.elements.date.value);
    target.form.elements.count.value = match?.count ?? '';
  }
});

dialog.addEventListener('close', () => {
  if (recorder?.state === 'recording') recorder.stop();
});

window.addEventListener('hashchange', () => {
  store.menu = false;
  if (slides && !location.hash.startsWith('#/')) return slides.sync();
  show();
  if (location.hash.startsWith('#/')) window.scrollTo({ top: 0, behavior: 'instant' });
});

setInterval(async () => {
  if (!store.owner || !store.data?.projects.some((row) => ['queued', 'running'].includes(row.job?.status))) return;
  try {
    const before = currentProject()?.job?.status;
    const data = await cabinet('/state');
    store.data = data;
    if (before === 'running' || before === 'queued') {
      if (currentProject()?.job?.status === 'ready' && store.videoTab === 'edit' && !dialog.open) {
        toast('Предпросмотр готов');
        navigate(projectHref(store.project) + '/export');
      } else if (!dialog.open && !document.activeElement?.closest('form')) show();
    } else if (!dialog.open && !document.activeElement?.closest('form')) show();
  } catch {
    return;
  }
}, 2500);

try { Object.assign(store.auth, JSON.parse(sessionStorage.getItem('mc-intent') || '{}')); } catch { /* Пустой выбор при первом запуске. */ }
try {
  const result = await api('/auth/me');
  Object.assign(store, { owner: result.owner, data: result.state });
} catch {
  if (location.hash.startsWith('#/')) {
    show();
    showAuth();
  }
}
show();
