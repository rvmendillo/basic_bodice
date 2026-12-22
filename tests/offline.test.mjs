import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync } from 'node:fs';
import { OFFLINE_FILES, OFFLINE_MB, PACKAGES, downloadAll, offlineStatus, removeFiles } from '../js/offline.js';

const root = new URL('../', import.meta.url);

test('offline list: every file exists, the size shown is right, the service worker caches the engines first', () => {
  const bytes = OFFLINE_FILES.reduce((n, f) => n + statSync(new URL(f, root)).size, 0);
  assert.equal(Math.round(bytes / 1048576), OFFLINE_MB, `${(bytes / 1048576).toFixed(1)} MB`);
  assert.ok(readFileSync(new URL('index.html', root), 'utf8').includes(`about ${OFFLINE_MB} MB`), 'the About note says the same size');
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const isEngine = new Function('url', `${sw.match(/const isEngine = ([^;]+);/)[1].replace(/^\(url\) => /, 'return ')};`);
  for (const f of OFFLINE_FILES.filter((x) => /^vendor\/(opencascade|pyodide|mediapipe)/.test(x))) assert.ok(isEngine(`https://x.example/app/${f}`), f);
  assert.ok(!isEngine('https://x.example/app/js/app.js'));
  const assets = sw.match(/const ASSETS = \[([^\]]*)\]/)[1]; // code loaded on first use is downloaded, not precached
  for (const f of ['js/comic.js', 'js/styles/draft.js', 'js/styles/skirts.js', 'js/drapestyle.js', 'js/facefit.js']) assert.ok(OFFLINE_FILES.includes(f) && !assets.includes(`'./${f}'`), f);
});

test('downloadAll: fetches every file in order, reports progress, lists failures without stopping', async () => {
  const asked = [], progress = [];
  const fetchFn = async (u) => {
    asked.push(new URL(u).pathname);
    if (asked.length === 2) throw new TypeError('offline');
    return asked.length === 3 ? new Response('no', { status: 404 }) : new Response('x');
  };
  const r = await downloadAll('https://x.example/app/', { fetchFn, onProgress: (d, t) => progress.push(`${d}/${t}`) });
  assert.equal(asked.length, OFFLINE_FILES.length);
  assert.equal(asked[0], '/app/notes/users.enc.json');
  assert.deepEqual(r.failed, OFFLINE_FILES.slice(1, 3));
  assert.equal(r.ok, false);
  assert.equal(progress.at(-1), `${OFFLINE_FILES.length}/${OFFLINE_FILES.length}`);
  assert.deepEqual(await downloadAll('https://x.example/', { fetchFn: async () => new Response('x') }), { ok: true, failed: [] });
});

test('offlineStatus: counts stored files; no Cache API counts none', async () => {
  const have = new Set(OFFLINE_FILES.slice(0, 4).map((f) => `https://x.example/app/${f}`));
  const caches = { match: async (u) => (have.has(u) ? new Response('x') : undefined) };
  assert.deepEqual(await offlineStatus('https://x.example/app/', caches), { stored: 4, total: OFFLINE_FILES.length });
  assert.deepEqual(await offlineStatus('https://x.example/app/', null), { stored: 0, total: OFFLINE_FILES.length });
});

test('packages: each lists real files, says its size, none shares a file, and together they are the whole download', () => {
  const size = (files) => files.reduce((n, f) => n + statSync(new URL(f, root)).size, 0) / 1048576;
  const all = PACKAGES.flatMap((p) => p.files);
  assert.equal(new Set(all).size, all.length, 'a file in two packages');
  assert.deepEqual(all, [...OFFLINE_FILES]);
  for (const p of PACKAGES) {
    assert.ok(p.id && p.name && p.about && p.files.length, p.id);
    assert.ok(Math.abs(size(p.files) - p.mb) < 0.15, `${p.id}: ${size(p.files).toFixed(2)} MB, says ${p.mb}`);
  }
  assert.equal(Math.round(PACKAGES.reduce((n, p) => n + p.mb, 0)), OFFLINE_MB);
  assert.deepEqual(PACKAGES.find((p) => p.id === 'notes').files, ['notes/users.enc.json', 'notes/notes.enc.json', 'vendor/qrcode/qrcode.js', 'js/publish.js']); // with the QR code of the notes' in-app code, and publishing
});

test('removeFiles: deletes a package from every cache the app keeps; no Cache API removes none', async () => {
  const stores = { a: new Set(['https://x.example/app/notes/voice.enc.json', 'https://x.example/app/js/app.js']), b: new Set(['https://x.example/app/notes/voice.enc.json']) };
  const cachesApi = { keys: async () => Object.keys(stores), open: async (k) => ({ delete: async (u) => stores[k].delete(u) }) };
  assert.equal(await removeFiles('https://x.example/app/', ['notes/voice.enc.json'], cachesApi), 2);
  assert.deepEqual([...stores.a], ['https://x.example/app/js/app.js']);
  assert.equal(await removeFiles('https://x.example/app/', ['notes/voice.enc.json'], null), 0);
});

test('downloadAll and offlineStatus take a package\'s own files', async () => {
  const p = PACKAGES.find((x) => x.id === 'voice'), asked = [];
  const r = await downloadAll('https://x.example/app/', { files: p.files, fetchFn: async (u) => { asked.push(new URL(u).pathname); return new Response('x'); } });
  assert.deepEqual(asked, ['/app/notes/voice.enc.json']);
  assert.equal(r.ok, true);
  const caches = { match: async () => new Response('x') };
  assert.deepEqual(await offlineStatus('https://x.example/app/', caches, p.files), { stored: 1, total: 1 });
});
