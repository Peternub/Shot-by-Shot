import { button, e, store } from './ui.js';

const demos = [
  { niche: 'Кофейня',
    title: 'Чем латте отличается от капучино?', frames: ['Два стакана сверху', 'Пролив эспрессо крупно', 'Как взбивается молоко'],
    lines: ['У напитков одна основа — эспрессо.', 'Сравните, сколько молока в каждой чашке.', 'Заходите попробовать оба напитка.'] },
  { niche: 'Барбершоп',
    title: 'Как мастер делает плавный переход?', frames: ['Инструменты на столе', 'Движение машинки сбоку', 'Готовый переход крупно'],
    lines: ['Сначала мастер намечает форму.', 'Затем убирает границу между длинами.', 'Посмотрите на результат и запишитесь.'] },
  { niche: 'Салон красоты',
    title: 'Как выглядит аккуратное покрытие?', frames: ['Палитра оттенков сверху', 'Кисточка и руки крупно', 'Готовые ногти у окна'],
    lines: ['Подбираем оттенок при дневном свете.', 'Посмотрите, как мастер наносит покрытие.', 'Понравился цвет? Запишитесь на маникюр.'] }
];

const example = () => demos.find((demo) => demo.niche === store.data?.profile?.niche) ?? demos[0];
export const demoNiche = () => example().niche;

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


export function demoPanel() {
  return `<div class="gate-world">
    <div class="gate-content" aria-live="polite" aria-atomic="true">
      ${button('Создать сценарий', 'demo-script', { variant: 'primary' })}
    </div>
  </div>`;
}

async function advance(content) {
  const world = document.querySelector('.gate-world');
  if (!world || world.inert) return;
  world.scrollIntoView({ behavior: 'instant', block: 'center' });
  const panel = world.querySelector('.gate-content');
  const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.inert = true;
  panel.classList.add('passing');
  await mountDemo(true);
  if (hall && animate) await new Promise((resolve) => setTimeout(resolve, 1750));
  if (!world.isConnected) return;
  panel.innerHTML = content;
  panel.classList.remove('passing');
  panel.inert = false;
  panel.querySelector('h2').focus({ preventScroll: true });
}

export const demoActions = {
  'demo-script': () => {
    const demo = example();
    return advance(`<div class="gate-copy">
      <h2 tabindex="-1">${e(demo.title)}</h2>
      <p>${demo.lines.map(e).join(' ')}</p>
      ${button('Что нужно снять?', 'demo-shoot', { variant: 'primary' })}
    </div>`);
  },
  'demo-shoot': () => advance(`<div class="gate-copy">
    <h2 tabindex="-1">Что снять</h2>
    <ol>${example().frames.map((line, i) => `<li><span>${[3,17,10][i]} с</span>${e(line)}</li>`).join('')}</ol>
    ${button('Добавить материалы и смонтировать', 'demo-mount', { variant: 'primary' })}
  </div>`),
  'demo-mount': () => advance('<h2 class="gate-finale" tabindex="-1">Ролик готов</h2>')
};
