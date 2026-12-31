import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { dataDir } from './config.js';
import { db } from './db.js';

const directory = resolve(process.env.BACKUP_DIR || join(dataDir, 'backups'));
const day = 86400000;
let backingUp = false;

export async function maintainBackups(now = new Date()) {
  if (backingUp) return;
  backingUp = true;
  const stamp = now.toISOString().slice(0, 10);
  const target = join(directory, 'main-character-' + stamp + '.sqlite');
  const pending = target + '.partial';
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const files = await readdir(directory);
    if (!files.includes('main-character-' + stamp + '.sqlite')) {
      await rm(pending, { force: true });
      await backup(db, pending);
      const verify = new DatabaseSync(pending, { readOnly: true });
      try {
        const checks = verify.prepare('PRAGMA quick_check').all();
        const schema = verify.prepare("SELECT name FROM sqlite_master WHERE name = 'workspaces'").get();
        if (!schema || !checks.length || checks.some((row) => row.quick_check !== 'ok')) {
          throw new Error('Проверка копии SQLite не пройдена.');
        }
      } finally {
        verify.close();
      }
      await rename(pending, target);
    }
    const cutoff = new Date(now.getTime() - 7 * day).toISOString().slice(0, 10);
    for (const filename of files) {
      if (/^main-character-\d{4}-\d{2}-\d{2}\.sqlite$/.test(filename) && filename.slice(15, 25) < cutoff) {
        await rm(join(directory, filename), { force: true });
      }
    }
  } catch (error) {
    await rm(pending, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    backingUp = false;
  }
}

export function startBackups() {
  const run = () => { void maintainBackups().catch(() => console.error('Не удалось создать резервную копию базы.')); };
  run();
  setInterval(run, 60 * 60 * 1000).unref();
}
