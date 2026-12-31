import express from 'express';
import { fileURLToPath } from 'node:url';
import { cabinet } from './cabinet.js';
import { startEditingQueue } from './editing.js';
import { startBackups } from './backups.js';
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
const pathFromRoot = (path) => fileURLToPath(new URL('../' + path, import.meta.url));
app.use('/three', express.static(pathFromRoot('node_modules/three/build')));
app.use('/shared', express.static(pathFromRoot('shared')));
app.use('/icons', express.static(pathFromRoot('node_modules/lucide-static/icons')));
app.use('/fonts', express.static(pathFromRoot('node_modules/@fontsource-variable/manrope/files')));
app.use(express.static(pathFromRoot('public')));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && (error.status < 500 || error.publicMessage) ? error.status : 500;
  res.status(status).json({ error: status === 500 ? 'Не удалось обработать запрос.' : (error.publicMessage ?? 'Проверьте данные запроса.') });
});

app.listen(port, localMode ? '127.0.0.1' : '0.0.0.0', () => {
  startEditingQueue();
  startBackups();
  console.log('MAIN CHARACTER: ' + appUrl.origin);
});
