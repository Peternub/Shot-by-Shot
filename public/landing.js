import { plans } from '/shared/domain.js';
import { brand, button, e, icon, nav, nf, pill, store } from './ui.js';

const demos = [
  { niche: 'Кофейня', file: 'coffee', icon: 'coffee', title: 'Чем латте отличается от капучино?', frames: ['Два стакана сверху', 'Пролив эспрессо крупно', 'Как взбивается молоко'], final: 'Покажите текстуру пены и пригласите попробовать оба напитка.' },
  { niche: 'Барбершоп', file: 'barber', icon: 'scissors', title: 'Как мастер делает плавный переход?', frames: ['Инструменты на столе', 'Движение машинки сбоку', 'Готовый переход крупно'], final: 'Покажите результат с двух ракурсов и предложите записаться.' },
  { niche: 'Салон красоты', file: 'salon', icon: 'heart', title: 'Как выглядит аккуратное покрытие?', frames: ['Палитра оттенков сверху', 'Кисточка и руки крупно', 'Готовые ногти у окна'], final: 'Покажите оттенок при дневном свете и пригласите на запись.' }
];

export function pricing(cardsOnly = false) {
  return `<div class="price-grid">${plans.map((plan) => `<article class="price-card ${plan.soon ? '' : 'featured'}">
    <div class="flex between"><h3>${plan.name}</h3>${plan.soon ? pill('Скоро') : pill('Доступен', 'green')}</div>
    <div class="price-number">${nf(plan.price)} ₽ <small> / месяц</small></div>
    <p>${plan.caption}</p>
    <ul class="clean-list"><li>${icon('check')} ${plan.scenarios} сценариев</li><li>${icon('check')} Монтажей: ${plan.exports}</li>
    <li>${icon('check')} Экспорт 1080 × 1920</li></ul>
    ${button(plan.soon ? (cardsOnly ? 'Выбрать после запуска' : 'Выбрать тариф') : cardsOnly ? 'Текущий тариф' : 'Начать бесплатно',
      cardsOnly ? 'no-op' : 'signup-plan', { variant: plan.soon ? 'secondary' : 'primary', right: 'arrow-up-right', value: plan.id, disabled: cardsOnly })}
  </article>`).join('')}</div>`;
}

export function demoPanel() {
  const demo = demos[store.demo];
  return `<div class="demo-picker" role="group" aria-label="Ниша для примера">
      ${demos.map((row, i) => `<button type="button" class="demo-pill ${i === store.demo ? 'current' : ''}" data-action="demo" data-value="${i}" aria-pressed="${i === store.demo}">${icon(row.icon)} ${row.niche}</button>`).join('')}
    </div>
    <div class="demo-layout">
      <article class="demo-script card"><p class="eyebrow">Сценарий · ${e(demo.niche)}</p><h3>${e(demo.title)}</h3>
        <ol class="demo-frames">${demo.frames.map((frame, i) => `<li><span>0${i + 1}</span><img src="/media/${demo.file}.webp" alt="" loading="lazy"><div><strong>${e(frame)}</strong><small>${[3, 6, 7][i]} сек · исходный кадр</small></div></li>`).join('')}</ol>
        <p class="demo-note">${e(demo.final)}</p>
      </article>
      <article class="demo-result"><div class="demo-player"><video controls preload="none" playsinline poster="/media/${demo.file}.webp" aria-label="Демонстрационный ролик">
        <source src="/media/${demo.file}.mp4" type="video/mp4"></video></div><div><h3>Готовый ролик</h3><span>9:16 · MP4</span></div></article>
    </div>`;
}

export function landing() {
  const authenticated = Boolean(store.owner);
  const cta = (title, variant = 'primary') => authenticated
    ? nav('Открыть кабинет', '#/overview', variant, 'arrow-up-right')
    : button(title, 'signup', { variant, right: 'arrow-up-right' });
  return `<div class="landing" id="top">
    <header class="site-header frame">${brand('#top')}<nav aria-label="Навигация по странице"><a href="#demo">Демо</a><a href="#prices">Тарифы</a><a href="#faq">Вопросы</a></nav>
      <div class="site-actions">${authenticated ? '' : button('Войти', 'login', { variant: 'text-btn' })}${cta('Попробовать бесплатно')}</div>
    </header>
    <main>
      <section class="hero frame">
        <div class="hero-copy"><p class="eyebrow label-line"><span></span> ИИ-ПРОДЮСЕР ДЛЯ МАЛОГО БИЗНЕСА</p>
          <h1>От идеи до<br><em>готового</em><br>ролика<span class="title-dot">.</span></h1>
          <p class="hero-description">Снимайте на телефон по готовому сценарию. MAIN CHARACTER соберёт видео, добавит титры и подскажет, что снять дальше.</p>
          <div class="flex hero-actions">${cta('Попробовать бесплатно')}${nav('Смотреть демо', '#demo', 'secondary', 'play')}</div>
          <p class="hero-foot">${icon('check')} Один монтаж в подарок · без привязки карты</p>
        </div>
        <div class="hero-visual">
          <div class="hero-rings" aria-hidden="true"></div>
          <div class="visual-caption"><span></span> ВИДЕО ДЛЯ СОЦСЕТЕЙ</div>
          <div class="hero-phone"><img src="/media/coffee.webp" alt="Бариста наливает молоко в чашку" fetchpriority="high"><div class="phone-shade"></div>
            <div class="phone-top"><span></span> 30 СЕК</div><div class="phone-caption">Латте или<br>капучино?</div>
          </div>
          <div class="float-frame"><div class="float-icon">${icon('clapperboard')}</div><div><strong>Сценарий готов</strong><small>5 сцен для съёмки</small></div></div>
          <div class="float-export"><div class="float-icon">${icon('check')}</div><div><strong>Монтаж завершён</strong><small>MP4 · 1080 × 1920</small></div></div>
        </div>
      </section>
      <section class="process-strip frame" aria-label="Этапы работы">
        ${[['lightbulb', 'Идея и сценарий'], ['camera', 'Съёмка по кадрам'], ['clapperboard', 'Автоматический монтаж'], ['chart-no-axes-combined', 'Отчёт по публикациям']].map(([symbol, title]) =>
          `<div>${icon(symbol)}<span>${title}</span></div>`).join('')}
      </section>
      <section id="demo" class="frame marketing-section">
        <div class="marketing-intro"><p class="eyebrow">Демо</p><h2>Путь от сценария<br>до публикации</h2><p>Выберите нишу и посмотрите, какие кадры снять и как они соберутся в ролик.</p></div>
        <div id="demo-panel">${demoPanel()}</div>
      </section>
      <section id="prices" class="price-section"><div class="frame marketing-section">
        <div class="marketing-intro"><p class="eyebrow">Тарифы</p><h2>Начните с одного ролика</h2><p>В пилоте можно подготовить сценарий, смонтировать и скачать видео бесплатно.</p></div>
        ${pricing()}
      </div></section>
      <section id="faq" class="frame marketing-section faq">
        <div class="marketing-intro"><p class="eyebrow">Ответы на вопросы</p><h2>Что нужно для старта</h2></div>
        <div>
          <details><summary>Можно снимать без лица? ${icon('plus')}</summary><p>Да. Выберите этот режим в анкете. Сценарий будет построен вокруг рук, предметов или записи экрана.</p></details>
          <details><summary>На что снимать? ${icon('plus')}</summary><p>Достаточно телефона. По каждому кадру вы получите подсказку с ракурсом, действием, длительностью и репликой.</p></details>
          <details><summary>Кто публикует видео? ${icon('plus')}</summary><p>Вы скачиваете готовое видео и публикуете его в Reels, TikTok, YouTube Shorts или VK Клипах. После публикации добавьте ссылку и показатели для отчёта.</p></details>
          <details><summary>Нужна ли карта для пробного монтажа? ${icon('plus')}</summary><p>Карта не нужна. Пробный тариф включает один экспорт вертикального MP4.</p></details>
        </div>
      </section>
      <section class="frame closing"><div><h2>Снимите первый ролик</h2><p>Выберите, что хотите показать клиентам. Сценарий и монтаж возьмёт на себя продюсер.</p></div>${cta('Попробовать бесплатно')}</section>
    </main>
    <footer class="frame site-footer">${brand('#top')}<span>ИИ-продюсер для малого бизнеса</span><a href="#top">Наверх ${icon('arrow-up')}</a></footer>
  </div>`;
}

export const demoNiche = () => demos[store.demo].niche;
