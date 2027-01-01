// The service worker (sw.js), run in Node with made-up caches and a made-up site: a version is installed whole or not at
// all, only with the files it was published with, and the app never runs two versions' code at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { hashOf, sealWorker } from '../scripts/build-pages.mjs';

const SOURCE = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const BASE = 'https://site.example/app/';
const ASSETS = [...SOURCE.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1] || 'index.html');
/** A site's files: every asset, with this version's own text, and some downloads. */
const siteOf = (v, extra = {}) => ({ ...Object.fromEntries(ASSETS.map((f) => [f, `${f} of ${v}`])), 'notes/users.enc.json': 'users', 'assets/avatar.bin': 'body 1', 'vendor/three/three.js': 'three 1', 'notes/voice.enc.json': 'voice 1', ...extra });

/** Cache Storage in memory, shared by every worker of a test. */
function cacheStorage() {
  const all = new Map();
  const abs = (r) => new URL(typeof r === 'string' ? r : r.url, BASE).href;
  const cacheOf = (m, fetchFn) => ({
    match: async (r) => m.get(abs(r))?.clone(), put: async (r, res) => { m.set(abs(r), res.clone()); }, delete: async (r) => m.delete(abs(r)),
    keys: async () => [...m.keys()].map((url) => ({ url })),
    add: async (r) => { const res = await fetchFn(r); if (!res.ok) throw new TypeError('bad'); m.set(abs(r), res); },
  });
  return { all, on: (fetchFn) => ({
    open: async (n) => { if (!all.has(n)) all.set(n, new Map()); return cacheOf(all.get(n), fetchFn); },
    keys: async () => [...all.keys()], delete: async (n) => all.delete(n),
    match: async (r) => { for (const m of all.values()) { const hit = m.get(abs(r)); if (hit) return hit.clone(); } return undefined; },
  }) };
}
/** A worker of version `v`, sealed for `files` unless `sealed` is false; `serve(path, request)` answers for the site. */
function worker({ v = '1.54.0', files = siteOf(v), serve = (p) => files[p], storage = cacheStorage(), sealed = true } = {}) {
  let text = SOURCE.replace(/const VERSION = '[^']+'/, `const VERSION = '${v}'`);
  if (sealed) text = sealWorker(text, Object.fromEntries(Object.entries(files).filter(([f]) => f !== 'notes/users.enc.json').map(([f, t]) => [f, hashOf(Buffer.from(t))])));
  const handlers = {}, asked = [], self = { skipped: 0, claimed: 0, updates: 0 };
  let offline = false;
  const fetchFn = async (r, init = {}) => {
    const url = new URL(typeof r === 'string' ? r : r.url, BASE), path = decodeURIComponent(url.pathname.slice(5)) || 'index.html';
    asked.push({ path, v: url.searchParams.get('v'), cache: init.cache ?? r.cache });
    if (offline) throw new TypeError('offline');
    const body = serve(path, url);
    const res = body === undefined ? new Response('no', { status: 404 }) : new Response(body, { headers: { 'content-type': 'text/x' } });
    Object.defineProperty(res, 'type', { value: 'basic' });
    return res;
  };
  const scope = {
    self: { location: new URL('sw.js', BASE), addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => { self.skipped++; }, clients: { claim: async () => { self.claimed++; } }, registration: { update: async () => { self.updates++; }, get waiting() { return self.waiting ?? null; } } },
    caches: storage.on(fetchFn), fetch: fetchFn, crypto, URL, Response, Request: class { constructor(url, init) { this.url = url; Object.assign(this, init); } }, btoa, console,
    setTimeout: (f) => setTimeout(f, 0),
  };
  vm.runInNewContext(text, scope);
  const fire = async (type, extra = {}) => { const waits = []; handlers[type]({ ...extra, waitUntil: (p) => waits.push(p) }); for (const w of waits) await w; return waits.length; };
  /** What the page gets for `path`: the body, 'network' when the worker leaves it to the browser, or 'error'. */
  const get = async (path, init = {}) => {
    let answer = null; const waits = [];
    handlers.fetch({ request: { method: 'GET', url: new URL(path, BASE).href, mode: 'cors', cache: 'default', ...init }, respondWith: (p) => { answer = p; }, waitUntil: (p) => waits.push(p) });
    if (!answer) return 'network';
    const res = await Promise.resolve(answer).catch(() => Response.error()), body = res.type === 'error' ? 'error' : await res.text();
    await Promise.all(waits);
    return body;
  };
  return { fire, get, asked, self, storage, files, offline: (on) => { offline = on; }, install: () => fire('install'), activate: () => fire('activate') };
}
const cached = (w, name, path) => w.storage.all.get(name)?.get(new URL(path, BASE).href);
const cacheName = (w) => [...w.storage.all.keys()].filter((n) => /^bodice-\d/.test(n));

test('install: every file of the app, checked, then it waits for the app (nothing older here)', async () => {
  const w = worker();
  await w.install();
  assert.equal(w.self.skipped, 0);
  const [name] = cacheName(w);
  assert.match(name, /^bodice-1\.54\.0-[0-9a-f]{10}$/);
  for (const f of ASSETS) assert.equal(await cached(w, name, f).clone().text(), `${f} of 1.54.0`, f);
  const app = w.asked.filter((a) => a.path !== 'notes/users.enc.json');
  assert.ok(app.every((a) => a.v), 'each asked at an address of its own, so no older copy can answer');
  assert.equal(new Set(app.map((a) => a.path)).size, new Set(ASSETS).size);
  w.offline(true);
  assert.equal(await w.get('notes/users.enc.json'), 'users', 'the approved devices are kept for the first offline start');
});

test('install: a file the site still serves in its old form is asked again; if it stays old, nothing is installed', async () => {
  let old = 2; // the first two answers are the old file (a copy on the way, just after a deploy)
  const files = siteOf('1.54.0'), late = worker({ files, serve: (p) => (p === 'js/app.js' && old-- > 0 ? 'js/app.js of 1.53.1' : files[p]) });
  await late.install();
  assert.equal(await cached(late, cacheName(late)[0], 'js/app.js').text(), 'js/app.js of 1.54.0');
  assert.deepEqual(late.asked.filter((a) => a.path === 'js/app.js').map((a) => a.cache), ['default', 'reload', 'reload']);
  const never = worker({ files, serve: (p) => (p === 'js/app.js' ? 'js/app.js of 1.53.1' : files[p]) });
  await assert.rejects(never.install(), /js\/app\.js is not the one version 1\.54\.0 was published with/);
  // tried again at the next check: only what is missing is asked for
  never.asked.length = 0;
  const again = worker({ files, storage: never.storage });
  await again.install();
  assert.deepEqual(again.asked.map((a) => a.path), ['js/app.js', 'notes/users.enc.json']);
});

test('install over an older version: unchanged files are copied, not downloaded; one before 1.54 is replaced at once', async () => {
  const storage = cacheStorage(), old = siteOf('1.53.1', { 'js/calc.js': 'same calc', './': 'x' }), m = new Map();
  for (const [f, t] of Object.entries(old)) m.set(new URL(f, BASE).href, new Response(t, { headers: { 'content-type': 'text/x' } })); // kept without a mark
  storage.all.set('bodice-1.53.1', m);
  const files = siteOf('1.54.0', { 'js/calc.js': 'same calc' }), w = worker({ files, storage });
  await w.install();
  assert.ok(!w.asked.some((a) => a.path === 'js/calc.js'), 'unchanged: copied');
  assert.ok(w.asked.some((a) => a.path === 'js/app.js'));
  assert.equal(w.self.skipped, 1, 'the open page of a version before 1.54 waits for a new controller');
  await w.activate();
  assert.deepEqual(cacheName(w).length, 1);
  assert.equal(w.self.claimed, 1);
  const next = worker({ v: '1.55.0', storage });
  await next.install();
  assert.equal(next.self.skipped, 0, 'from 1.54 on, it waits for the app to start it');
  await next.fire('message', { data: { type: 'take-over' } });
  assert.equal(next.self.skipped, 1);
});

test('activate: only this app\'s old caches go (the site\'s origin is shared), and downloads no longer published', async () => {
  const w = worker(), c = w.storage.on(async () => new Response('x'));
  for (const n of ['other-app-v3', 'bodice-1.40.0', 'bodice-engines-occt-1.2.1-pyodide-314.0.8-mediapipe-1.5.0']) await c.open(n);
  const d = await c.open('bodice-downloads-v1');
  for (const f of ['assets/avatar.bin', 'assets/gone.bin', 'notes/users.enc.json', 'https://elsewhere.example/x']) await d.put(f, new Response('x'));
  await w.install(); await w.activate();
  const names = [...w.storage.all.keys()];
  assert.ok(names.includes('other-app-v3') && names.includes('bodice-engines-occt-1.2.1-pyodide-314.0.8-mediapipe-1.5.0') && !names.includes('bodice-1.40.0'), names.join());
  assert.deepEqual((await d.keys()).map((r) => r.url.replace(BASE, '')).sort(), ['assets/avatar.bin', 'notes/users.enc.json']);
});

test('opening: the app comes from the device, whole and in one version, whatever the site has now', async () => {
  const files = siteOf('1.54.0'); let site = files;
  const w = worker({ files, serve: (p) => site[p] });
  await w.install(); await w.activate(); w.asked.length = 0;
  site = siteOf('1.55.0'); // published since
  assert.equal(await w.get('./', { mode: 'navigate' }), 'index.html of 1.54.0');
  assert.equal(await w.get('./?x=1', { mode: 'navigate' }), 'index.html of 1.54.0');
  assert.equal(await w.get('js/studio/ui.js'), 'js/studio/ui.js of 1.54.0', 'a screen opened for the first time after a deploy is still this version\'s');
  assert.equal(w.asked.length, 0, 'nothing asked of the network');
  assert.equal(await w.get('js/version.js', { cache: 'no-store' }), 'network', 'Check for updates asks the site');
  assert.equal(await w.get('https://elsewhere.example/x'), 'network');
  assert.equal(await w.get('js/app.js', { method: 'POST' }), 'network');
});

test('a file of the app gone from the cache: fetched again and checked; never another version\'s code beside this one\'s', async () => {
  const files = siteOf('1.54.0'); let site = files;
  const w = worker({ files, serve: (p) => site[p] });
  await w.install(); await w.activate();
  const c = w.storage.all.get(cacheName(w)[0]), drop = (f) => c.delete(new URL(f, BASE).href);
  drop('js/tour.js');
  assert.equal(await w.get('js/tour.js'), 'js/tour.js of 1.54.0');
  assert.equal(await cached(w, cacheName(w)[0], 'js/tour.js').text(), 'js/tour.js of 1.54.0', 'kept again');
  drop('js/tour.js'); site = siteOf('1.55.0');
  assert.equal(await w.get('js/tour.js'), 'error');
  assert.equal(w.self.updates, 1, 'and it looks for the new version');
  c.clear(); // all of it gone (the browser made room): the site's newest, whole
  assert.equal(await w.get('./', { mode: 'navigate' }), 'index.html of 1.55.0');
  c.clear();
  assert.equal(await w.get('js/app.js'), 'js/app.js of 1.55.0');
});

test('downloads: kept once used, taken from the device while they are the right ones, renewed when a version changed them', async () => {
  const w = worker();
  await w.install(); await w.activate(); w.asked.length = 0;
  assert.equal(await w.get('assets/avatar.bin'), 'body 1');
  assert.equal(await w.get('assets/avatar.bin'), 'body 1');
  assert.equal(await w.get('vendor/three/three.js'), 'three 1');
  assert.deepEqual(w.asked.map((a) => a.path), ['assets/avatar.bin', 'vendor/three/three.js'], 'the second time from the device');
  const files = siteOf('1.55.0', { 'assets/avatar.bin': 'body 2', 'vendor/three/three.js': 'three 2' }), next = worker({ v: '1.55.0', files, storage: w.storage });
  await next.install(); await next.activate();
  next.offline(true);
  assert.equal(await next.get('assets/avatar.bin'), 'body 1', 'offline, an older body is better than none');
  assert.equal(await next.get('vendor/three/three.js'), 'error', 'code is not');
  await next.fire('message', { data: { type: 'renew' } }); // offline: next time
  next.offline(false); next.asked.length = 0;
  next.self.waiting = {}; await next.fire('message', { data: { type: 'renew' } }); next.self.waiting = null;
  assert.deepEqual(next.asked, [], 'a newer version waits for this one to finish: nothing is begun');
  await next.fire('message', { data: { type: 'renew' } });
  assert.deepEqual(next.asked.map((a) => a.path).sort(), ['assets/avatar.bin', 'vendor/three/three.js'], 'only what is stored here and changed');
  next.offline(true);
  assert.equal(await next.get('assets/avatar.bin'), 'body 2');
  assert.equal(await next.get('vendor/three/three.js'), 'three 2');
  assert.equal(await next.get('notes/voice.enc.json'), 'error', 'never downloaded, and offline');
  next.offline(false);
  const other = worker({ v: '1.55.0', files, storage: w.storage, serve: (p) => (p === 'notes/voice.enc.json' ? 'voice 2' : files[p]) });
  assert.equal(await other.get('notes/voice.enc.json'), 'voice 2', 'data published on its own is still read');
  assert.equal(await other.get('assets/none.bin'), 'no', 'a missing file is the site\'s own answer');
});

test('the users file: always the newest from the site, the kept one offline; never an error over it', async () => {
  let users = 'users 1';
  const w = worker({ serve: (p) => (p === 'notes/users.enc.json' ? users : siteOf('1.54.0')[p]) });
  await w.install();
  assert.equal(await w.get('notes/users.enc.json'), 'users 1');
  users = 'users 2';
  assert.equal(await w.get('notes/users.enc.json'), 'users 2');
  assert.equal(w.asked.at(-1).cache, 'no-cache');
  users = undefined; // a 404 for a moment
  assert.equal(await w.get('notes/users.enc.json'), 'no');
  w.offline(true);
  assert.equal(await w.get('notes/users.enc.json'), 'users 2');
  assert.equal(await w.get('icons/unknown.png'), 'error');
  assert.equal(await w.get('some/page', { mode: 'navigate' }), 'index.html of 1.54.0', 'offline, another address in the app opens the app');
});

test('the engines: from their own cache once used, across versions', async () => {
  const f = 'vendor/pyodide/pyodide.mjs', w = worker({ files: siteOf('1.54.0'), serve: (p) => (p === f ? 'engine' : undefined) });
  assert.equal(await w.get(f), 'engine'); w.offline(true);
  assert.equal(await w.get(f), 'engine');
  assert.equal(await cached(w, 'bodice-engines-occt-1.2.1-pyodide-314.0.8-mediapipe-1.5.0', f).text(), 'engine');
});

test('in the source tree (no hashes): every file fresh from the server, kept for offline use', async () => {
  let site = siteOf('dev 1');
  const w = worker({ sealed: false, serve: (p) => site[p] });
  await w.install(); await w.activate();
  assert.deepEqual(cacheName(w), ['bodice-1.54.0']);
  assert.ok(w.asked.every((a) => a.cache === (a.path === 'notes/users.enc.json' ? 'no-cache' : 'reload')), 'never the browser\'s older copy');
  site = siteOf('dev 2');
  assert.equal(await w.get('js/app.js'), 'js/app.js of dev 2');
  w.offline(true);
  assert.equal(await w.get('js/app.js'), 'js/app.js of dev 2');
  assert.equal(await w.get('./', { mode: 'navigate' }), 'index.html of dev 1');
  await w.fire('message', { data: { type: 'renew' } });
});

test('a program file is asked for by its content: from the device when it is this version\'s, else exactly that one or an error', async () => {
  const files = siteOf('1.54.1'), named = (f, text) => `${f}?v=${encodeURIComponent(hashOf(Buffer.from(text)))}`;
  let site = files;
  const w = worker({ v: '1.54.1', files, serve: (p) => site[p] }), own = named('js/tour.js', files['js/tour.js']);
  await w.install(); await w.activate(); w.asked.length = 0;
  assert.equal(await w.get(own), 'js/tour.js of 1.54.1');
  assert.equal(await w.get(`${own}?again=1`), 'js/tour.js of 1.54.1', 'asked for again after a load that failed (js/ondemand.js)');
  assert.equal(await w.get(named('css/styles.css', files['css/styles.css'])), 'css/styles.css of 1.54.1');
  assert.deepEqual(w.asked, [], 'nothing asked of the network');
  // a page of the next version, opened while this one still answers: its own file, which does not take the place of this one's
  site = siteOf('1.55.0');
  assert.equal(await w.get(named('js/tour.js', site['js/tour.js'])), 'js/tour.js of 1.55.0');
  assert.equal(await w.get(own), 'js/tour.js of 1.54.1');
  assert.equal(w.self.updates, 0);
  // a page of an older version, still open in another tab: an error, never this version's file
  assert.equal(await w.get(named('js/tour.js', 'js/tour.js of 1.54.0')), 'error');
  assert.equal(await w.get(named('js/gone.js', 'a file this version no longer has')), 'error');
  assert.equal(w.self.updates, 2, 'and it looks for the new version');
  // all of it gone from the device: still never another version's file in the place of the one asked for
  w.storage.all.get(cacheName(w)[0]).clear();
  assert.equal(await w.get(own), 'error');
  assert.equal(await w.get('js/tour.js'), 'js/tour.js of 1.55.0', 'asked for by its name alone (a page from before 1.54.1): the newest, as before');
  // what is no program file has no such address: an address typed with ?v= opens the app
  assert.equal(await worker({ sealed: false, serve: (p) => site[p] }).get('js/app.js?v=old'), 'js/app.js of 1.55.0', 'in the source tree the newest answers');
});

test('the version, when the app asks; other messages are ignored', async () => {
  const w = worker(); let said = null;
  await w.fire('message', { data: { type: 'version' }, ports: [{ postMessage: (v) => { said = v; } }] });
  assert.equal(said, '1.54.0');
  await w.fire('message', { data: null });
  assert.equal(w.self.skipped, 0);
  assert.throws(() => sealWorker('const HASHES = 1;', {}), /const HASHES = \{\}; not found/);
});
