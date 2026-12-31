import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { fail } from './business.js';

const fonts = [
  process.env.REPORT_FONT,
  join(process.env.WINDIR || 'C:/Windows', 'Fonts', 'arial.ttf'),
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/System/Library/Fonts/Supplemental/Arial.ttf'
].filter(Boolean);

export function writeReport(res, state, report) {
  const font = fonts.find((path) => existsSync(path));
  if (!font) fail('На сервере не настроен шрифт для PDF.', 503);
  const display = (number) => number == null ? 'Нет данных' : new Intl.NumberFormat('ru-RU').format(number);
  const document = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'Отчёт MAIN CHARACTER' } });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="main-character-report.pdf"' });
  document.pipe(res);
  document.font(font).fillColor('#D86952').fontSize(13).text('MAIN CHARACTER');
  document.moveDown().fillColor('#26231F').fontSize(23).text('Отчёт по публикациям');
  document.moveDown(0.5).fontSize(12).text((state.profile?.business ?? '') + '   |   ' + report.start + ' – ' + report.end);
  document.moveDown().text('Ролики: ' + report.unique + '     Размещения: ' + report.placements);
  document.text('План: ' + report.planned + '     Заявки: ' + report.leads);
  document.text('Просмотры: ' + display(report.views) + (report.incomplete ? '  (неполные данные)' : ''));
  document.moveDown().fontSize(16).text('Подписчики');
  document.fontSize(11);
  if (!report.followers.length) document.text('Нет данных');
  for (const row of report.followers) {
    document.moveDown(0.5).text(row.account.platform + ' · ' + row.account.name);
    document.text('Начало: ' + display(row.start) + '   Конец: ' + display(row.end) + '   Разница: ' + display(row.delta) +
      (row.growth == null ? '' : '   Рост: ' + display(row.growth) + '%'));
    if (row.measuredAt) document.text('Последний замер: ' + row.measuredAt + ' · Вручную');
  }
  document.moveDown().fontSize(16).text('Публикации');
  document.fontSize(11);
  if (!report.publications.length) document.text('Нет данных');
  for (const row of report.publications) {
    const account = state.accounts.find((item) => item.id === row.accountId);
    document.moveDown(0.5).text((account?.platform ?? '') + ' · ' + row.date + ' · Просмотры: ' + display(row.views));
    document.text(row.url, { link: row.url });
    if (row.measuredAt) document.text('Замер: ' + row.measuredAt + ' · Вручную');
  }
  document.end();
}
