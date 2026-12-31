import { button, e, icon, nav, store } from './ui.js';

const demos = [
  { niche: 'Кофейня', file: 'coffee', icon: 'coffee',
    title: 'Чем латте отличается от капучино?', frames: ['Два стакана сверху', 'Пролив эспрессо крупно', 'Как взбивается молоко'],
    lines: ['У напитков одна основа — эспрессо.', 'Сравните, сколько молока в каждой чашке.', 'Заходите попробовать оба напитка.'] },
  { niche: 'Барбершоп', file: 'barber', icon: 'scissors',
    title: 'Как мастер делает плавный переход?', frames: ['Инструменты на столе', 'Движение машинки сбоку', 'Готовый переход крупно'],
    lines: ['Сначала мастер намечает форму.', 'Затем убирает границу между длинами.', 'Посмотрите на результат и запишитесь.'] },
  { niche: 'Салон красоты', file: 'salon', icon: 'heart',
    title: 'Как выглядит аккуратное покрытие?', frames: ['Палитра оттенков сверху', 'Кисточка и руки крупно', 'Готовые ногти у окна'],
    lines: ['Подбираем оттенок при дневном свете.', 'Посмотрите, как мастер наносит покрытие.', 'Понравился цвет? Запишитесь на маникюр.'] }
];

const gates = [['Сценарий', 'scroll-text'], ['Съёмка', 'camera'], ['Монтаж', 'clapperboard']];
const flow = { stage: 0, furthest: 0, materials: false, mounting: false, version: 0 };
const archive = ['Зацепка', 'Основная часть', 'Действие зрителя'];

export const demoNiche = () => demos[store.demo].niche;

let hall;
let loading;

export async function mountDemo(enter = false) {
  const world = document.querySelector('.gate-world');
  if (!world) {
    hall?.detach();
    return;
  }
  loading ??= import('./hall.js').then(({ createHall }) => createHall()).catch(() => null);
  hall = await loading;
  if (world.isConnected) hall?.attach(world, enter && !matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function door() {
  return `<div class="gate-doors" aria-hidden="true"><div class="gate-leaf"></div><div class="gate-leaf"></div></div>`;
}

function welcome(demo) {
  return `<div class="gate-welcome">
    <span class="gate-emblem">${icon('sparkles')}</span>
    <h3 id="gate-title" tabindex="-1">Первый ролик<br>для вашего бизнеса</h3>
    ${button('Создать сценарий', 'demo-script', { variant: 'accent', right: 'arrow-right' })}
    <small>Демо · ${e(demo.niche)}</small>
  </div>`;
}

function script(demo) {
  return `<div class="gate-paper">
    <div class="gate-paper-head"><span class="gate-paper-icon">${icon('scroll-text')}</span><span>Сценарий готов · 30 сек</span></div>
    <h3 id="gate-title" tabindex="-1">${e(demo.title)}</h3>
    <ol class="gate-script">${demo.lines.map((line, i) => `<li><strong>${archive[i]}</strong><span>${e(line)}</span></li>`).join('')}</ol>
    ${button('Что нужно снять?', 'demo-shoot', { variant: 'primary', right: 'arrow-right' })}
  </div>`;
}

function shoot(demo) {
  return `<div class="gate-paper">
    <div class="gate-paper-head"><span class="gate-paper-icon">${icon('camera')}</span><span>${flow.materials ? 'Материалы добавлены' : 'План съёмки · 3 кадра'}</span></div>
    <h3 id="gate-title" tabindex="-1">${flow.materials ? 'Всё готово к монтажу' : 'Что нужно снять'}</h3>
    <ol class="gate-shots">${demo.frames.map((frame, i) => `<li><div class="gate-thumb">
      <img src="/media/${demo.file}.webp" alt="" loading="lazy">${flow.materials ? icon('check') : ''}</div>
      <div><strong>${e(frame)}</strong><small>${flow.materials ? 'Демоисходник добавлен' : ['Начало · 3 сек', 'Процесс · 17 сек', 'Результат · 10 сек'][i]}</small></div></li>`).join('')}</ol>
    ${flow.mounting ? `<p class="gate-loading" role="status">${icon('loader-circle')} Собираем ролик…</p>` :
      button(flow.materials ? 'Сделать монтаж' : 'Добавить материалы', flow.materials ? 'demo-mount' : 'demo-materials',
        { variant: 'primary', right: flow.materials ? 'arrow-right' : 'plus' })}
  </div>`;
}

function result(demo) {
  const signup = store.owner ? nav('Открыть кабинет', '#/overview', 'primary', 'arrow-right')
    : button('Создать свой ролик', 'signup', { variant: 'primary', right: 'arrow-right' });
  return `<div class="gate-paper gate-complete">
    <div class="gate-paper-head"><span class="gate-paper-icon">${icon('check')}</span><span>Монтаж завершён</span></div>
    <h3 id="gate-title" tabindex="-1">Ролик готов</h3>
    <video controls controlslist="nodownload" disablepictureinpicture preload="none" playsinline
      poster="/media/${demo.file}.webp" aria-label="Демонстрационный ролик">
      <source src="/media/${demo.file}.mp4" type="video/mp4">
    </video>
    <div class="gate-result-actions">
      <button type="button" class="btn secondary" disabled aria-describedby="gate-download-help">${icon('lock-keyhole')} Скачать ролик</button>
      ${signup}
    </div>
    <small id="gate-download-help">Скачивание доступно для роликов из вашего кабинета.</small>
  </div>`;
}

export function demoPanel(enter = false) {
  const demo = demos[store.demo];
  const active = Math.max(0, flow.stage - 1);
  const screens = [welcome, script, shoot, result];

  return `<div class="demo-picker" role="group" aria-label="Выберите нишу">
      ${demos.map((row, i) => `<button type="button" class="demo-pill ${i === store.demo ? 'current' : ''}"
        data-action="demo-niche" data-value="${i}" aria-pressed="${i === store.demo}">${icon(row.icon)} ${e(row.niche)}</button>`).join('')}
    </div>
    <div class="gate-world" data-gate="${active}">
      <ol class="gate-steps" aria-label="Этапы демо">
        ${gates.map(([label, symbol], i) => `<li><button type="button" data-action="demo-stage" data-value="${i + 1}"
          ${i === active ? 'aria-current="step"' : ''} ${i + 1 > flow.furthest || flow.mounting ? 'disabled' : ''}>
          <span>${icon(i < active ? 'check' : symbol)}</span>${label}</button></li>`).join('')}
      </ol>
      <div class="gate-stage">
        <div class="gate-arch ${flow.stage ? 'gate-open' : ''} ${enter ? 'gate-enter' : ''}">
          ${door()}
          <div class="gate-content">${screens[flow.stage](demo)}</div>
        </div>
      </div>
      <div class="gate-footer">
        ${flow.stage ? button('Пройти заново', 'demo-reset', { variant: 'text-btn', symbol: 'rotate-ccw' }) : ''}
      </div>
    </div>`;
}

function redraw(enter = false, focus = '#gate-title') {
  const panel = document.querySelector('#demo-panel');
  if (!panel) return;
  panel.innerHTML = demoPanel(enter);
  void mountDemo(enter);
  panel.querySelector(focus)?.focus({ preventScroll: true });
}

function go(stage) {
  flow.stage = stage;
  flow.furthest = Math.max(stage, flow.furthest);
  redraw(true);
}

function reset(focus) {
  Object.assign(flow, { stage: 0, furthest: 0, materials: false, mounting: false, version: flow.version + 1 });
  redraw(false, focus);
}

export const demoActions = {
  'demo-niche': (value) => {
    const index = Number(value);
    if (!demos[index] || index === store.demo) return;
    store.demo = index;
    reset('[aria-pressed="true"]');
  },
  'demo-script': () => go(1),
  'demo-shoot': () => go(2),
  'demo-materials': () => {
    flow.materials = true;
    redraw(false, '[data-action="demo-mount"]');
  },
  'demo-mount': () => {
    if (flow.mounting || !flow.materials) return;
    const version = flow.version;
    flow.mounting = true;
    redraw(false);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      if (flow.version !== version) return;
      flow.mounting = false;
      go(3);
    }, reduced ? 0 : 780);
  },
  'demo-stage': (value) => {
    const stage = Number(value);
    if (!flow.mounting && stage <= flow.furthest && stage !== flow.stage) go(stage);
  },
  'demo-reset': () => reset('[data-action="demo-script"]')
};
