import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';

test('Возобновляемая загрузка и сборка одной 30-секундной версии', {
  skip: !process.env.RUN_MEDIA_TESTS, timeout: 240000
}, async () => {
  const temp = mkdtempSync(join(tmpdir(), 'main-character-media-'));
  process.env.DATA_DIR = temp;
  process.env.APP_URL = 'http://localhost:3000';
  process.env.DEV_SHOW_EMAIL_CODE = '1';
  process.env.PILOT_EXPORT_LIMIT = '2';
  delete process.env.SMTP_URL;
  const { auth } = await import('../server/auth.js');
  const { cabinet } = await import('../server/cabinet.js');
  const { db } = await import('../server/db.js');
  const { videoTool, probe } = await import('../server/ffmpeg.js');

  const app = express();
  app.use(express.json(), (req, res, next) => next());
  app.use('/auth', auth);
  app.use('/cabinet', cabinet);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  let cookie;
  async function json(route, method = 'GET', body, expected) {
    const response = await fetch(base + route, {
      method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await response.json();
    if (expected !== undefined) assert.equal(response.status, expected, JSON.stringify(data));
    else assert.ok(response.ok, JSON.stringify(data));
    return { data, response };
  }
  async function login(email) {
    const sent = await json('/auth/code', 'POST', { email });
    const verified = await json('/auth/verify', 'POST', { email, code: sent.data.devCode });
    return verified.response.headers.get('set-cookie').split(';')[0];
  }
  async function waitForExport(expected) {
    let state;
    for (let attempt = 0; attempt < 160; attempt++) {
      state = (await json('/cabinet/state')).data;
      if (state.projects[0].job?.status === 'failed') assert.fail(state.projects[0].job.error);
      if (state.exportsUsed === expected) return state;
      await delay(500);
    }
    assert.fail(JSON.stringify(state.projects[0].job));
  }

  try {
    cookie = await login('video@example.com');
    const original = cookie;
    const profile = {
      name: 'Пробный профиль', business: 'Кофейня', niche: 'Кофейня', city: 'Москва',
      services: 'Фильтр-кофе', audience: 'Гости', advantage: 'Свежие зёрна', booking: 'Загляните к нам',
      days: [0, 3], frequency: 3, minutes: 60, noFace: true
    };
    await json('/cabinet/profile', 'PUT', profile);
    const created = await json('/cabinet/projects', 'POST', { topic: 'Два способа заварить кофе' });
    const project = created.data.projects[0];
    const route = '/cabinet/projects/' + project.id;
    await json(route + '/ideas', 'POST', {});
    const scripted = await json(route + '/script', 'POST', { idea: 0, duration: 30 });
    const scenes = scripted.data.projects[0].scenes;
    const imagePath = join(temp, 'frame.png');
    await videoTool(['-f', 'lavfi', '-i', 'testsrc2=s=240x320:r=30', '-frames:v', '1', imagePath]);
    const image = readFileSync(imagePath);
    const dashPath = join(temp, '-frame.png.part');
    writeFileSync(dashPath, image);
    assert.equal((await probe(dashPath)).streams[0].codec_name, 'png');

    async function upload(scene, key) {
      const file = { key, name: 'кадр.png', size: image.length, sceneId: scene.id, purpose: 'shot' };
      const opened = await json(route + '/uploads', 'POST', file);
      const asset = route + '/uploads/' + opened.data.id;
      const half = Math.floor(image.length / 2);
      const send = async (offset, body) => {
        const response = await fetch(base + asset, {
          method: 'PUT', headers: { 'Upload-Offset': offset, 'Content-Type': 'application/octet-stream', Cookie: cookie }, body
        });
        assert.ok(response.ok, await response.text());
      };
      await send(0, image.subarray(0, half));
      const resumed = await json(route + '/uploads', 'POST', file);
      assert.equal(resumed.data.id, opened.data.id);
      assert.equal(resumed.data.offset, half);
      await send(half, image.subarray(half));
      await json(asset + '/finish', 'POST', {});
      return opened.data.id;
    }

    for (const [index, scene] of scenes.entries()) {
      if (index === 4) {
        const blocked = await json(route + '/render', 'POST', {}, 400);
        assert.match(blocked.data.error, /Сцена 5/);
      }
      await upload(scene, 'кадр-' + index);
    }
    cookie = null;
    cookie = await login('another@example.com');
    await json(route + '/render', 'POST', {}, 404);
    cookie = original;
    const first = await json(route + '/render', 'POST', { preview: true });
    const repeat = await json(route + '/render', 'POST', { preview: true });
    assert.equal(first.data.projects[0].job.id, repeat.data.projects[0].job.id);
    let preview;
    for (let attempt = 0; attempt < 160; attempt++) {
      const current = (await json('/cabinet/state')).data;
      if (current.projects[0].job.status === 'failed') assert.fail(current.projects[0].job.error);
      preview = current.projects[0].preview;
      assert.equal(current.exportsUsed, 0);
      if (preview) break;
      await delay(500);
    }
    assert.ok(preview);
    await json(route + '/files/' + preview.id + '/video/link', 'GET', undefined, 404);
    await json(route + '/files/' + preview.id + '/preview/link');
    await json(route + '/confirm-export/' + preview.id, 'POST', {});
    const duplicate = await json(route + '/confirm-export/' + preview.id, 'POST', {});
    assert.equal(duplicate.data.exportsUsed, 1);
    const ready = await waitForExport(1);
    const exported = ready.projects[0].exports[0];
    assert.equal(exported.fragments.length, 5);
    const link = await json(route + '/files/' + exported.id + '/video/link');
    const video = await fetch(base + link.data.url, { headers: { Cookie: cookie } });
    assert.ok(video.ok);
    const output = join(temp, 'output.mp4');
    writeFileSync(output, Buffer.from(await video.arrayBuffer()));
    const info = await probe(output);
    assert.ok(Math.abs(Number(info.format.duration) - 30) < 1);
    const picture = info.streams.find((row) => row.codec_type === 'video');
    assert.deepEqual([picture.codec_name, picture.width, picture.height, picture.r_frame_rate], ['h264', 1080, 1920, '30/1']);
    assert.equal(info.streams.find((row) => row.codec_type === 'audio').codec_name, 'aac');

    const take = await upload(scenes[0], 'новый-дубль');
    await json(route + '/scenes/' + scenes[0].id, 'PATCH', { assetId: take, subtitle: 'Обновлённый титр' });
    await json(route + '/render', 'POST', {});
    const revised = await waitForExport(2);
    assert.equal(revised.projects[0].exports[1].fragments[0].assetId, take);
    assert.equal(revised.projects[0].exports[1].fragments[0].subtitle, 'Обновлённый титр');
    const unchanged = await json(route + '/render', 'POST', {});
    assert.equal(unchanged.data.exportsUsed, 2);
    assert.equal(unchanged.data.projects[0].exports.length, 2);
    await json(route, 'DELETE');
    assert.equal((await json('/cabinet/state')).data.projects.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(temp, { recursive: true, force: true, maxRetries: 4 });
  }
});
