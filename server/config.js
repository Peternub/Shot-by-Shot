import { resolve } from 'node:path';

export const port = Number(process.env.PORT ?? 3000);
export const appUrl = new URL(process.env.APP_URL ?? ('http://localhost:' + port));
export const dataDir = resolve(process.env.DATA_DIR ?? 'data');
export const localMode = process.env.DEV_SHOW_EMAIL_CODE === '1' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(appUrl.hostname);
export const secureCookie = appUrl.protocol === 'https:';
export const smtpUrl = process.env.SMTP_URL;
export const mailFrom = process.env.MAIL_FROM;
