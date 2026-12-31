import { plans } from '/shared/domain.js';
import { brand, button, icon, nav, nf, pill, store } from './ui.js';
import { demoPanel } from './demo.js';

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

export function landing() {
  const authenticated = Boolean(store.owner);
  const cta = (title, variant = 'primary') => authenticated
    ? nav('Открыть кабинет', '#/overview', variant, 'arrow-up-right')
    : button(title, 'signup', { variant, right: 'arrow-up-right' });
  const header = `<header class="site-header frame">${brand('#top')}<nav aria-label="Навигация по странице"><a href="#demo">Демо</a><a href="#prices">Тарифы</a><a href="#faq">Вопросы</a></nav>
        <div class="site-actions">${authenticated ? nav('Кабинет', '#/overview', 'text-btn') : button('Войти', 'login', { variant: 'text-btn' })}</div>
      </header>`;
  return `<div class="landing">
    ${header}
    <main class="slide-stage">
    <div id="top" class="slide opening">
      <section class="hero frame">
        <div class="story-copy">
          <h1>Shot <em>by</em> Shot</h1>
          <p class="tagline">ИИ-ПРОДЮСЕР ДЛЯ<br>МАЛОГО БИЗНЕСА</p>
          ${cta('Попробовать бесплатно')}
        </div>
        <div class="story-photo"><img src="/media/coffee.webp" alt="Бариста наливает молоко в чашку" fetchpriority="high"></div>
      </section>
      <a class="scroll-hint frame" href="#story">${icon('arrow-down')} Как это работает</a>
    </div>
    <div id="story" class="slide opening">
      <section class="story frame">
        <div class="story-photo"><img src="/media/barber.webp" alt="Мастер за работой в барбершопе"></div>
        <div class="story-copy">
          <p class="eyebrow label-line"><span></span> Как это работает</p>
          <h2>Покажите своё дело <em>в кадре</em></h2>
          <p>Расскажите о своём бизнесе. ИИ предложит идею ролика, напишет сценарий и подскажет, что снять на телефон.</p>
          <p>Загрузите отснятые кадры. Shot by Shot соберёт их в вертикальное видео и добавит титры.</p>
        </div>
      </section>
      <a class="scroll-hint frame" href="#demo">${icon('arrow-down')} Посмотреть демо</a>
    </div>
    <section class="slide" id="demo" aria-label="Демонстрация создания ролика">${demoPanel()}</section>
      <section id="prices" class="slide price-section"><div class="frame marketing-section">
        <div class="marketing-intro"><p class="eyebrow">Тарифы</p><h2>Начните с одного ролика</h2><p>В пилоте можно подготовить сценарий, смонтировать и скачать видео бесплатно.</p></div>
        ${pricing()}
      </div></section>
      <div class="slide last-slide" id="faq">
      <section class="frame marketing-section faq">
        <div class="marketing-intro"><p class="eyebrow">Ответы на вопросы</p><h2>Что нужно для старта</h2></div>
        <div>
          <details><summary>Можно снимать без лица? ${icon('plus')}</summary><p>Да. Включите этот режим в настройках профиля. Сценарий будет построен вокруг рук, предметов или записи экрана.</p></details>
          <details><summary>На что снимать? ${icon('plus')}</summary><p>Достаточно телефона. По каждому кадру вы получите подсказку с ракурсом, действием, длительностью и репликой.</p></details>
          <details><summary>Кто публикует видео? ${icon('plus')}</summary><p>Вы скачиваете готовое видео и публикуете его в Reels, TikTok, YouTube Shorts или VK Клипах. После публикации добавьте ссылку и показатели для отчёта.</p></details>
          <details><summary>Нужна ли карта для пробного монтажа? ${icon('plus')}</summary><p>Карта не нужна. Пробный тариф включает один экспорт вертикального MP4.</p></details>
        </div>
      </section>
      <section class="frame closing"><div><h2>Снимите первый ролик</h2><p>Выберите, что хотите показать клиентам. Сценарий и монтаж возьмёт на себя продюсер.</p></div>${cta('Попробовать бесплатно')}</section>
      <footer class="frame site-footer">${brand('#top')}<span>ИИ-продюсер для малого бизнеса</span><a href="#top">Наверх ${icon('arrow-up')}</a></footer>
    </div>
    </main>
  </div>`;
}
