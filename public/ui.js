import { dateInZone, plans } from '/shared/domain.js';

export const store = {
  owner: null, data: null, section: 'overview', project: null, chat: null,
  demo: 0, auth: { step: 'email', email: '', desiredPlan: 'pilot', niche: 'Кофейня' },
  period: 'week', calendarDate: null, reportDate: null,
  videoTab: 'script', activeVersion: null, idea: 0, menu: false, pendingUploads: new Map()
};

export function e(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export const icon = (name, extra = '') => '<span class="icon ' + extra + '" style="--symbol:url(/icons/' + name + '.svg)" aria-hidden="true"></span>';
export const button = (label, action, options = {}) => {
  const { variant = 'secondary', symbol, right, value, disabled } = options;
  return `<button type="button" class="btn ${variant}" data-action="${action}" ${value == null ? '' : 'data-value="' + e(value) + '"'} ${disabled ? 'disabled' : ''}>
    ${symbol ? icon(symbol) : ''}<span>${e(label)}</span>${right ? icon(right) : ''}
  </button>`;
};
export const nav = (label, href, variant = 'secondary', symbol = '') =>
  `<a class="btn ${variant}" href="${e(href)}"><span>${e(label)}</span>${symbol ? icon(symbol) : ''}</a>`;
export const brand = (href = '/') => `<a class="brand" href="${href}"><img src="/mark.svg" width="38" height="38" alt=""><span>MAIN<br>CHARACTER<span class="brand-dot">.</span></span></a>`;
export const pill = (text, tone = '') => `<span class="pill ${tone}">${e(text)}</span>`;
export const empty = (symbol, text, action = '') => `<div class="empty">${icon(symbol)}<p>${e(text)}</p>${action}</div>`;
export const field = (label, name, value = '', options = {}) => {
  const { type = 'text', placeholder = '', required = true, extra = '' } = options;
  return `<label class="field"><span>${e(label)}</span><input type="${type}" name="${name}" value="${e(value)}" placeholder="${e(placeholder)}" ${required ? 'required' : ''} ${extra}></label>`;
};
export const textarea = (label, name, value = '', required = true, rows = 3) =>
  `<label class="field"><span>${e(label)}</span><textarea rows="${rows}" name="${name}" ${required ? 'required' : ''}>${e(value)}</textarea></label>`;
export const select = (label, name, options, current) =>
  `<label class="field"><span>${e(label)}</span><select name="${name}">${options.map((option) => {
    const [value, text] = Array.isArray(option) ? option : [option, option];
    return `<option value="${e(value)}" ${String(value) === String(current) ? 'selected' : ''}>${e(text)}</option>`;
  }).join('')}</select></label>`;
export const check = (label, name, checked, value = 'on') =>
  `<label class="check"><input type="checkbox" name="${name}" value="${e(value)}" ${checked ? 'checked' : ''}><span>${e(label)}</span></label>`;
export const submit = (label, symbol = 'arrow-right') =>
  `<button class="btn primary" type="submit"><span>${e(label)}</span>${icon(symbol)}</button>`;
export const nf = (value) => value == null ? 'Нет данных' : new Intl.NumberFormat('ru-RU').format(value);
export const shortDate = (date, options = { day: 'numeric', month: 'short' }) => date ?
  new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options }).format(new Date(date.slice(0, 10) + 'T12:00:00Z')) : '—';
export const signed = (value) => value == null ? 'Нет данных' : (value > 0 ? '+' : '') + nf(value);
export const today = () => dateInZone(store.data?.profile?.timezone);
export const currentProject = () => store.data?.projects.find((item) => item.id === store.project);
export const activeAccounts = () => store.data.accounts.filter((row) => !row.archived);
export const projectHref = (id) => '#/videos/' + id;
export const statusLabel = { idea: 'Идея', script: 'Сценарий', shoot: 'Съёмка', edit: 'Монтаж', ready: 'Готово' };
export const pilot = plans[0];

export async function api(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const raw = body instanceof Blob;
  const response = await fetch('/api' + path, {
    method, signal, headers: raw ? headers : { 'Content-Type': 'application/json', ...headers },
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'Запрос не выполнен. Повторите попытку.'), {
    status: response.status, offset: result.offset
  });
  return result;
}

export const cabinet = (path, method, body) => api('/cabinet' + path, { method, body });

export function toast(message, error = false) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.toggle('error', error);
  element.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { element.hidden = true; }, 4400);
}
