import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';

test('Код одноразовый, а состояние нового владельца изолировано', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'main-character-'));
  process.env.DATA_DIR = temp;
  process.env.APP_URL = 'http://localhost:3000';
  process.env.DEV_SHOW_EMAIL_CODE = '1';
  delete process.env.SMTP_URL;
  const { auth, sameOrigin } = await import('../server/auth.js');
  const { db, updateWorkspace } = await import('../server/db.js');
  const app = express();
  app.use('/api/auth', sameOrigin, express.json(), auth);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });

  async function post(route, data, headers = {}) {
    return fetch('http://127.0.0.1:' + server.address().port + '/api/auth/' + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data)
    });
  }

  try {
    assert.equal((await post('code', { email: 'a@example.com' }, { origin: 'https://other.example' })).status, 403);
    const email = 'a@example.com';
    const sent = await post('code', { email });
    const { devCode } = await sent.json();
    assert.match(devCode, /^\d{6}$/);
    assert.equal((await post('code', { email })).status, 429);
    assert.equal((await post('verify', { email, code: '000000' })).status, 400);
    const verified = await post('verify', { email, code: devCode });
    assert.match(verified.headers.get('set-cookie'), /HttpOnly/);
    const { owner } = await verified.json();
    assert.equal((await post('verify', { email, code: devCode })).status, 400);
    updateWorkspace(owner.id, (state) => { state.profile = { name: 'Первая кофейня' }; });
    const second = 'b@example.com';
    const next = await (await post('code', { email: second })).json();
    const other = await (await post('verify', { email: second, code: next.devCode })).json();
    assert.notEqual(other.owner.id, owner.id);
    assert.equal(other.state.profile, null);

    process.env.BACKUP_DIR = join(temp, 'backup');
    const { maintainBackups } = await import('../server/backups.js');
    await maintainBackups(new Date('2026-03-01T10:00:00Z'));
    const restored = new DatabaseSync(join(temp, 'backup', 'main-character-2026-03-01.sqlite'), { readOnly: true });
    try {
      assert.equal(restored.prepare('SELECT COUNT(*) AS count FROM owners').get().count, 2);
      const snapshot = restored.prepare('SELECT data FROM workspaces WHERE owner_id = ?').get(owner.id);
      assert.equal(JSON.parse(snapshot.data).profile.name, 'Первая кофейня');
    } finally {
      restored.close();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
