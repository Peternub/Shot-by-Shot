import { randomBytes, randomInt, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { appUrl, localMode, mailFrom, secureCookie, smtpUrl } from './config.js';
import { db, transaction, workspace } from './db.js';

const cookieName = 'mc_session';
const sessionLife = 30 * 24 * 60 * 60 * 1000;
const codeLife = 10 * 60 * 1000;
const resendDelay = 30 * 1000;
const transport = smtpUrl && mailFrom ? nodemailer.createTransport(smtpUrl) : null;

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function codeDigest(email, salt, code) {
  return digest(email + ':' + salt + ':' + code);
}

function sessionDigest(req) {
  const token = (req.headers.cookie ?? '').match(/(?:^|;\s*)mc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? digest(token) : null;
}

function readEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ? email : null;
}

export function ownerFromRequest(req) {
  const key = sessionDigest(req);
  if (!key) return null;
  return db.prepare(
    'SELECT owners.id, owners.email FROM sessions JOIN owners ON owners.id = sessions.owner_id ' +
    'WHERE sessions.digest = ? AND sessions.expires_at > ?'
  ).get(key, Date.now()) ?? null;
}

export function requireOwner(req, res, next) {
  const owner = ownerFromRequest(req);
  if (!owner) return res.status(401).json({ error: 'Войдите, чтобы продолжить.' });
  req.owner = owner;
  next();
}

export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if ((origin && origin !== appUrl.origin) || req.get('sec-fetch-site') === 'cross-site') {
    return res.status(403).json({ error: 'Запрос с другого сайта отклонён.' });
  }
  next();
}

const sessionCookie = { httpOnly: true, secure: secureCookie, sameSite: 'lax', path: '/' };
export const auth = Router();

auth.post('/code', async (req, res) => {
  const email = readEmail(req.body?.email);
  if (!email) return res.status(400).json({ error: 'Введите корректный адрес почты.' });
  if (!transport && !localMode) return res.status(503).json({ error: 'Отправка писем временно недоступна.' });

  const now = Date.now();
  const bucket = digest(req.ip ?? 'local');
  const hour = Math.floor(now / 3600000);
  const code = String(randomInt(100000, 1000000));
  const salt = randomBytes(16).toString('hex');
  const storedDigest = salt + ':' + codeDigest(email, salt, code);
  const allowed = transaction(() => {
    db.prepare('DELETE FROM request_limits WHERE window < ?').run(hour - 1);
    db.prepare('DELETE FROM email_codes WHERE expires_at < ?').run(now);
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    const old = db.prepare('SELECT sent_at FROM email_codes WHERE email = ?').get(email);
    const rate = db.prepare('SELECT count FROM request_limits WHERE bucket = ? AND window = ?').get(bucket, hour);
    if ((old && now - old.sent_at < resendDelay) || (rate?.count ?? 0) >= 20) return false;
    db.prepare('INSERT INTO request_limits VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET count = count + 1')
      .run(bucket, hour);
    db.prepare('INSERT OR REPLACE INTO email_codes (email, digest, expires_at, sent_at) VALUES (?, ?, ?, ?)')
      .run(email, storedDigest, now + codeLife, now);
    return true;
  });
  if (!allowed) return res.status(429).json({ error: 'Подождите перед повторной отправкой кода.' });

  if (transport) {
    try {
      await transport.sendMail({
        from: mailFrom, to: email, subject: 'Код входа в MAIN CHARACTER',
        text: 'Код входа: ' + code + '. Он действует 10 минут.'
      });
    } catch {
      db.prepare('DELETE FROM email_codes WHERE email = ? AND digest = ?').run(email, storedDigest);
      return res.status(502).json({ error: 'Письмо не отправилось. Запросите код ещё раз.' });
    }
  }
  res.json({ resendAfter: 30, ...(localMode && !transport ? { devCode: code } : {}) });
});

auth.post('/verify', (req, res) => {
  const email = readEmail(req.body?.email);
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!email || !/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Введите шесть цифр из письма.' });

  const now = Date.now();
  const token = randomBytes(32).toString('hex');
  const result = transaction(() => {
    const record = db.prepare('SELECT * FROM email_codes WHERE email = ?').get(email);
    if (!record || record.expires_at <= now || record.attempts >= 5) return null;
    const [salt, expected] = record.digest.split(':');
    if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(codeDigest(email, salt, code), 'hex'))) {
      db.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE email = ?').run(email);
      return null;
    }
    db.prepare('DELETE FROM email_codes WHERE email = ?').run(email);
    let owner = db.prepare('SELECT id, email FROM owners WHERE email = ?').get(email);
    if (!owner) {
      owner = { id: randomUUID(), email };
      db.prepare('INSERT INTO owners VALUES (?, ?, ?)').run(owner.id, email, now);
      db.prepare('INSERT INTO workspaces VALUES (?, ?)').run(owner.id, JSON.stringify({
        profile: null, accounts: [], goals: [], strategy: null, projects: [],
        publications: [], followers: [], chats: [], exportsUsed: 0, scenariosUsed: 0
      }));
    }
    const previous = sessionDigest(req);
    if (previous) db.prepare('DELETE FROM sessions WHERE digest = ?').run(previous);
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), owner.id, now + sessionLife);
    return { owner, state: workspace(owner.id) };
  });
  if (!result) return res.status(400).json({ error: 'Код неверный или истёк. Проверьте письмо или запросите новый.' });
  res.cookie(cookieName, token, { ...sessionCookie, maxAge: sessionLife }).json(result);
});

auth.post('/logout', (req, res) => {
  const key = sessionDigest(req);
  if (key) db.prepare('DELETE FROM sessions WHERE digest = ?').run(key);
  res.clearCookie(cookieName, sessionCookie).json({ ok: true });
});

auth.get('/me', requireOwner, (req, res) => {
  res.json({ owner: req.owner, state: workspace(req.owner.id) });
});
