import { addDays } from '/shared/domain.js';
import {
  button, check, e, empty, field, icon, nav, nf, pill, projectHref, select, shortDate, statusLabel, store, submit, textarea, today
} from './ui.js';

const steps = [['script', 'Сценарий', 'file-text'], ['shoot', 'Съёмка', 'camera'], ['edit', 'Монтаж', 'clapperboard'], ['export', 'Экспорт', 'download']];

export function videos() {
  const projects = store.data.projects;
  const card = (project) => `<a class="project-card card" href="${projectHref(project.id)}">
    <div class="project-cover ${project.exports.length ? 'complete' : ''}">${icon(project.exports.length ? 'film' : 'clapperboard')}
      ${pill(statusLabel[project.status], project.exports.length ? 'green' : '')}</div>
    <div><h3>${e(project.topic)}</h3><span>${project.scenes.length ? project.duration + ' сек · ' : ''}${project.date ? shortDate(project.date) : shortDate(project.createdAt)}</span></div>
    ${icon('arrow-up-right', 'project-arrow')}</a>`;
  if (!projects.length) return `<section class="card section-card video-empty">
      ${empty('clapperboard', 'Начните со своей темы, задачи из плана или голосовой заметки.',
        button('Новый ролик', 'new-project', { symbol: 'plus', variant: 'primary' }))}</section>`;
  const drafts = projects.filter((row) => row.status !== 'ready');
  const ready = projects.filter((row) => row.status === 'ready');
  return `<div class="project-groups">
    ${drafts.length ? `<section><h2>Черновики <span class="muted">${drafts.length}</span></h2><div class="project-grid">${drafts.map(card).join('')}</div></section>` : ''}
    ${ready.length ? `<section><h2>Готовые ролики <span class="muted">${ready.length}</span></h2><div class="project-grid">${ready.map(card).join('')}</div></section>` : ''}
  </div>`;
}

function uploadControl(label, purpose, scene = '', capture = false) {
  const visual = purpose === 'shot';
  const accept = visual ? (capture ? 'video/*' : 'video/mp4,video/quicktime,video/webm,image/jpeg,image/png,.mov') :
    'audio/*,.weba,.m4a,.mp3,.wav';
  return `<label class="btn secondary upload-control">${icon(capture ? 'camera' : 'upload')}<span>${label}</span>
    <input type="file" data-upload="${purpose}" data-scene="${scene}" accept="${accept}" ${capture ? 'capture="environment"' : ''}></label>`;
}

function script(project) {
  const selected = Math.min(store.idea, Math.max(0, project.ideas.length - 1));
  return `<div class="editor-two">
      <section class="card section-card"><div class="section-title"><div><h2>Начало ролика</h2><p>Выберите формулировку, с которой начнётся видео.</p></div></div>
        <form id="ideas-form" class="form-stack">
          ${textarea('Голосовая заметка или уточнение темы', 'transcript', project.transcript, false)}
          <div class="flex wrap">${button('Записать заметку', 'record-note', { symbol: 'mic' })}
            ${uploadControl('Загрузить аудио', 'note')}${submit(project.ideas.length ? 'Обновить идеи' : 'Предложить три начала', 'sparkles')}</div>
        </form>
        ${project.assets.filter((asset) => asset.purpose === 'note' && asset.status === 'ready').map((asset) =>
          `<div class="measurement"><span>${e(asset.name)}</span>${button('Расшифровать', 'transcribe', { value: asset.id })}</div>`).join('')}
        ${project.ideas.length ? `<div class="idea-list" role="group" aria-label="Начало ролика">${project.ideas.map((idea, i) =>
          `<button type="button" class="idea ${selected === i ? 'selected' : ''}" aria-pressed="${selected === i}" data-action="pick-idea" data-value="${i}">
            <span class="idea-number">${i + 1}</span> <strong>${e(idea)}</strong> ${selected === i ? icon('check') : ''}</button>`).join('')}</div>
        <form id="script-form" class="inline-form">
          ${select('Длительность', 'duration', [[15, '15 сек'], [30, '30 сек'], [60, '60 сек']], project.duration)}
          ${submit(project.scenes.length ? 'Пересобрать сценарий' : 'Создать сценарий', 'sparkles')}
        </form>` : ''}
      </section>
      <section class="card section-card"><div class="section-title"><div><h2>Сцены</h2><p>${project.scenes.length ? project.scenes.length + ' сцен · ' + project.duration + ' сек · 9:16' : 'Список появится после создания сценария.'}</p></div></div>
        ${project.scenes.length ? project.scenes.map((scene, i) =>
          `<article class="scene-mini"><span class="idea-number">${i + 1}</span><div><h3>${e(scene.title)}</h3><p>${e(scene.action)}</p>
          <small>${e(scene.angle)} · ${scene.duration} сек</small></div>
          <button type="button" class="icon-btn" data-action="edit-scene" data-value="${scene.id}" aria-label="Править сцену">${icon('pencil')}</button></article>`).join('') +
          nav('Перейти к съёмке', projectHref(project.id) + '/shoot', 'primary', 'arrow-right') :
          empty('list-video', 'Сначала выберите начало ролика.')}</section>
    </div>`;
}

function takeRow(asset, scene) {
  const selected = scene.assetId === asset.id || scene.audioId === asset.id;
  const warnings = [
    asset.dark ? 'Темновато' : '', asset.blurry ? 'Возможное размытие' : '',
    asset.duration != null && asset.kind !== 'audio' && asset.duration < scene.duration - 0.1 ? 'Короткий дубль' : '',
    scene.speech && asset.kind !== 'audio' && !asset.hasAudio && !scene.audioId ? 'Нет звука' : ''
  ].filter(Boolean);
  return `<div class="take-row"><div><strong>${e(asset.name)}</strong><small>${asset.status === 'ready' ?
    [asset.duration == null ? 'Фото' : Math.round(asset.duration * 10) / 10 + ' сек', ...warnings].join(' · ') :
    'Загрузка не завершена. Выберите тот же файл, чтобы продолжить.'}</small></div>
    <div class="flex wrap">${asset.status === 'ready' ? [
      selected ? pill('В монтаже', 'green') : button(warnings.length ? 'Оставить' : 'Выбрать', 'select-take', { value: scene.id + ':' + asset.id }),
      button('Открыть', 'open-file', { value: asset.id + ':source', symbol: 'play' }),
      asset.hasAudio ? button('Речь', 'transcribe', { value: asset.id }) : ''
    ].join('') : ''}
    <button class="icon-btn" data-action="delete-asset" data-value="${asset.id}" aria-label="Удалить исходник">${icon('trash-2')}</button></div></div>`;
}

function shoot(project) {
  if (!project.scenes.length) return empty('camera', 'Создайте сценарий перед съёмкой.', nav('К сценарию', projectHref(project.id) + '/script', 'primary'));
  return `<section class="card section-card"><div class="section-title"><div><h2>Карточки кадров</h2><p>${project.scenes.filter((scene) => scene.assetId).length} из ${project.scenes.length} кадров готовы</p></div>
      ${nav('К монтажу', projectHref(project.id) + '/edit', 'primary', 'arrow-right')}</div>
      <div class="scene-list">${project.scenes.map((scene, i) => `<article class="scene-card">
        <div class="scene-head"><div class="idea-number">${i + 1}</div><div><h3>${e(scene.title)}</h3><small>${scene.duration} сек · ${e(scene.angle)}</small></div>
          ${scene.locked ? pill('Закреплена') : ''}${pill(scene.assetId ? 'Готово' : 'Нужен кадр', scene.assetId ? 'green' : 'warm')}</div>
        <dl class="shot-guide"><div><dt>Объект</dt><dd>${e(scene.subject)}</dd></div><div><dt>Действие</dt><dd>${e(scene.action)}</dd></div>
          <div><dt>Реплика</dt><dd>${e(scene.line || 'Без речи')}</dd></div></dl>
        <div class="flex wrap">${uploadControl('Снять', 'shot', scene.id, true)}
          ${uploadControl(scene.assetId ? 'Заменить' : 'Загрузить', 'shot', scene.id)}
          ${uploadControl('Озвучка', 'speech', scene.id)}
          ${button('Править', 'edit-scene', { value: scene.id, symbol: 'pencil' })}</div>
        ${project.assets.filter((asset) => asset.sceneId === scene.id).map((asset) => takeRow(asset, scene)).join('')}
      </article>`).join('')}</div>
    </section>`;
}

function edit(project) {
  if (!project.scenes.length) return empty('clapperboard', 'Добавьте сценарий и исходники.', nav('К сценарию', projectHref(project.id) + '/script', 'primary'));
  const busy = ['running', 'queued'].includes(project.job?.status);
  const files = project.assets.filter((file) => file.purpose === 'music' && file.status === 'ready');
  return `<div class="editor-two"><section class="card section-card"><div class="section-title"><div><h2>Порядок и титры</h2><p>${project.duration} сек · 30 кадр/с</p></div></div>
    ${project.scenes.map((scene, i) => `<div class="scene-mini"><span class="idea-number">${i + 1}</span>
      <div><h3>${e(scene.title)}</h3><p>${e(scene.subtitle || 'Без титра')}</p><small>Начало: ${scene.start} сек · длительность ${scene.duration} сек</small></div>
      <div class="scene-tools"><button class="icon-btn" data-action="move-scene-up" data-value="${scene.id}" aria-label="Выше" ${i ? '' : 'disabled'}>${icon('chevron-up')}</button>
      <button class="icon-btn" data-action="move-scene-down" data-value="${scene.id}" aria-label="Ниже" ${i === project.scenes.length - 1 ? 'disabled' : ''}>${icon('chevron-down')}</button>
      <button class="icon-btn" data-action="edit-scene" data-value="${scene.id}" aria-label="Править титр">${icon('pencil')}</button></div></div>`).join('')}
    </section><section class="card section-card"><div class="section-title"><div><h2>Оформление</h2><p>Титры, обложка, фон и подпись к публикации.</p></div></div>
      <form id="edit-form" class="form-stack">
        ${field('Заголовок', 'topic', project.topic)}
        ${select('Стиль монтажа', 'style', [['calm', 'Спокойный'], ['dynamic', 'Динамичный']], project.style)}
        ${select('Стиль титров', 'titleStyle', [['dark', 'Белый текст на тёмном фоне'], ['light', 'Тёмный текст на светлом фоне']], project.titleStyle)}
        ${field('Кадр обложки, секунда', 'coverAt', project.coverAt ?? 0, { type: 'number', extra: 'min="0" max="' + Math.max(0, project.duration - 1) + '"' })}
        ${select('Фоновая музыка', 'musicId', [['', 'Без музыки'], ...files.map((asset) => [asset.id, asset.name])], project.musicId)}
        ${uploadControl('Загрузить разрешённый трек', 'music')}
        ${textarea('Подпись к публикации', 'caption', project.caption, false)}
        ${busy ? '' : submit('Сохранить правки', 'check')}
      </form>
      ${project.job?.status === 'failed' ? `<div class="notice notice-warm" role="alert">${e(project.job.error)}</div>` : ''}
      ${busy ? `<div class="render-status"><strong>${project.job.status === 'queued' ? 'В очереди' : 'Собираем ролик'}</strong>
        <progress max="100" value="${project.job.progress}" aria-label="Прогресс монтажа"></progress><p>Вкладку можно закрыть.</p></div>` :
        button(project.job?.status === 'failed' ? 'Повторить монтаж' : project.exports.length ? 'Предпросмотр новой версии' : 'Собрать ролик',
          'render', { variant: 'primary', symbol: 'clapperboard' })}
      </section></div>`;
}

function exportsView(project) {
  if (!project.exports.length && !project.preview) return empty('download', 'Здесь появятся MP4, обложка и субтитры.',
    nav('К монтажу', projectHref(project.id) + '/edit', 'primary'));
  const allVersions = [...project.exports, ...(project.preview ? [project.preview] : [])];
  const selected = allVersions.find((row) => row.id === store.activeVersion) ?? allVersions.at(-1);
  const isPreview = selected.id === project.preview?.id;
  const purge = project.exports.length ? addDays(project.exports.at(-1).createdAt.slice(0, 10), 7) : null;
  return `<div class="editor-two export-grid"><section class="card section-card"><div class="export-preview">
      <video id="export-preview" data-version="${selected.id}" data-type="${isPreview ? 'preview' : 'video'}" controls playsinline preload="metadata" ${isPreview ? 'controlslist="nodownload"' : ''} aria-label="Предпросмотр ролика"></video></div></section>
    <section class="card section-card"><div class="section-title"><div><h2>${isPreview ? 'Предпросмотр' : 'Готовый ролик'}</h2><p>${isPreview ? 'Черновой просмотр · ' : '1080 × 1920 · H.264 / AAC · '}${selected.duration} сек</p></div>
      ${pill(isPreview ? 'Проверьте перед экспортом' : 'Готово', isPreview ? 'warm' : 'green')}</div>
      ${select('Версия', 'export-version', allVersions.map((entry, i) => [entry.id,
        entry.id === project.preview?.id ? 'Предпросмотр' : 'Версия ' + (i + 1) + ' · ' + shortDate(entry.createdAt)]), selected.id)}
      ${isPreview ? `<p class="muted">Перед скачиванием можно вернуться к монтажу и изменить ролик. Скачивание в 1080 × 1920 использует один монтаж.</p>
      <div class="file-actions">${button('Экспортировать и скачать MP4', 'confirm-export', { value: selected.id, symbol: 'download', variant: 'primary' })}
        ${nav('Вернуться к правкам', projectHref(project.id) + '/edit')}</div>` : `<div class="file-actions">
        ${[['Скачать MP4', 'video', 'primary'], ['Обложка JPEG', 'cover', 'secondary'], ['Субтитры SRT', 'subtitles', 'secondary'], ['Подпись TXT', 'caption', 'secondary']]
          .map(([label, type, variant]) => button(label, 'download-file', { value: selected.id + ':' + type, symbol: 'download', variant })).join('')}
        ${button('Копировать подпись', 'copy-caption', { value: project.id, symbol: 'copy' })}
        ${button('Добавить публикацию', 'publication', { value: project.id, symbol: 'plus' })}
      </div>`}
      ${selected.fragments.some((row) => row.warnings?.length) ? `<ul class="clean-list export-warnings">${selected.fragments.map((row, i) =>
        row.warnings?.length ? `<li>${icon('triangle-alert')} Сцена ${i + 1}: ${e(row.warnings.join(', '))}</li>` : '').join('')}</ul>` : ''}
      <p class="muted">${project.sourcesRemoved ? 'Исходники удалены по сроку хранения.' : purge ? 'Исходники хранятся до ' + shortDate(purge) + '. Готовый файл доступен после этой даты.' : 'Срок хранения исходников отсчитывается с первого экспорта.'}</p>
    </section></div>`;
}

export function videoProject(project) {
  if (!project) return empty('clapperboard', 'Проект недоступен.', nav('К списку проектов', '#/videos'));
  const tab = store.videoTab;
  const panels = { script, shoot, edit, export: exportsView };
  const upload = store.pendingUploads.get(project.id);
  return `<a class="back-link" href="#/videos">${icon('arrow-left')} Все ролики</a>
    <div class="page-heading editor-heading"><div><h1>${e(project.topic)}</h1><p>${statusLabel[project.status]} · 9:16 ${project.noFace ? '· Без лица' : ''}</p></div>
      <div class="flex wrap">${button('Запланировать', 'schedule', { symbol: 'calendar-days' })}
      ${button('Удалить проект', 'delete-project', { variant: 'text-btn', symbol: 'trash-2' })}</div></div>
    <nav class="step-nav" aria-label="Этапы создания видео">${steps.map(([key, title, symbol]) =>
      `<a href="${projectHref(project.id)}/${key}" ${tab === key ? 'aria-current="page"' : ''}>${icon(symbol)}${title}</a>`).join('')}</nav>
    ${upload ? `<div class="notice" role="status">${icon('upload')}<span id="upload-status">${e(upload.message)}</span></div>` : ''}
    ${project.exports.length && !project.sourcesRemoved && project.assets.length &&
      today() === addDays(project.exports.at(-1).createdAt.slice(0, 10), 6) ?
      '<div class="notice notice-warm" role="status">Завтра истечёт срок хранения исходников. Монтажи останутся доступны.</div>' : ''}
    ${panels[tab](project)}`;
}

export function sceneFields(scene) {
  return `<div class="form-grid">${field('Название', 'title', scene.title)}${field('Объект', 'subject', scene.subject)}
    ${field('Длительность, сек', 'duration', scene.duration, { type: 'number', extra: 'min="1" max="60"' })}
    ${field('Начало фрагмента, сек', 'start', scene.start, { type: 'number', extra: 'min="0" max="120" step="0.1"' })}
    ${field('Ракурс', 'angle', scene.angle)}${field('Действие', 'action', scene.action)}</div>
    ${textarea('Реплика', 'line', scene.line, false, 2)}${textarea('Титр', 'subtitle', scene.subtitle, false, 2)}
    <div class="check-row">${check('Закрепить сцену', 'locked', scene.locked)}${check('Требуется звук реплики', 'speech', scene.speech)}
    ${check('Подобрать начало реплики автоматически', 'autoSpeech', scene.autoSpeech !== false)}</div>`;
}
