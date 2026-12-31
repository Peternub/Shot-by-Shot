import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dataDir } from './config.js';

mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(join(dataDir, 'main-character.sqlite'));
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
db.exec(
  'CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY);'
);

export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

transaction(() => {
  if (db.prepare('SELECT 1 FROM migrations WHERE version = 1').get()) return;
  db.exec([
    'CREATE TABLE owners (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL);',
    'CREATE TABLE workspaces (owner_id TEXT PRIMARY KEY REFERENCES owners(id) ON DELETE CASCADE, data TEXT NOT NULL);',
    'CREATE TABLE email_codes (email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires_at INTEGER NOT NULL,',
    'sent_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);',
    'CREATE TABLE sessions (digest TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,',
    'expires_at INTEGER NOT NULL);',
    'CREATE TABLE request_limits (bucket TEXT NOT NULL, window INTEGER NOT NULL, count INTEGER NOT NULL,',
    'PRIMARY KEY (bucket, window));',
    'INSERT INTO migrations VALUES (1);'
  ].join(' '));
});

export function workspace(ownerId) {
  const row = db.prepare('SELECT data FROM workspaces WHERE owner_id = ?').get(ownerId);
  if (!row) throw new Error('Рабочее пространство недоступно.');
  return JSON.parse(row.data);
}

export function updateWorkspace(ownerId, fn) {
  return transaction(() => {
    const state = workspace(ownerId);
    const result = fn(state);
    db.prepare('UPDATE workspaces SET data = ? WHERE owner_id = ?').run(JSON.stringify(state), ownerId);
    return result ?? state;
  });
}
