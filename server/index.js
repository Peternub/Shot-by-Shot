import express from 'express';
import { cabinet } from './cabinet.js';
import { startEditingQueue } from './editing.js';
import { auth, sameOrigin } from './auth.js';
import { appUrl, localMode, port } from './config.js';

const app = express();
app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  next();
}, sameOrigin, express.json({ limit: '128kb' }));
app.use('/api/auth', auth);
app.use('/api/cabinet', cabinet);
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && (error.status < 500 || error.publicMessage) ? error.status : 500;
  res.status(status).json({ error: status === 500 ? 'Не удалось обработать запрос.' : (error.publicMessage ?? 'Проверьте данные запроса.') });
});

app.listen(port, localMode ? '127.0.0.1' : '0.0.0.0', () => {
  startEditingQueue();
  console.log('MAIN CHARACTER: ' + appUrl.origin);
});
