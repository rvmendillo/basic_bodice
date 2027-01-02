// The app's service worker. The app opens from this device at once, whole and in one version. A new version downloads in
// the background, is checked file by file, and waits until the app starts it at a moment that loses nothing (js/update.js).
// What is not the app itself (the class notes, the 3D person, the face model, the CAD engines) is kept once used or
// downloaded (About › Downloads).
const VERSION = '1.58.0'; // keep in step with js/version.js and package.json
// Filled in for the published site by scripts/build-pages.mjs: the start of each file's SHA-256, so a file is used only when
// it is the one this version was published with (GitHub Pages and the browser may keep an older copy for 10 minutes).
// Empty in the source tree: there every file comes fresh from the server.
const HASHES = {};
const BUILD = '';
const CACHE = `bodice-${VERSION}${BUILD && `-${BUILD}`}`;
// The Full CAD check's engines (about 60 MB unpacked, 17 MB to download) and the face model: fetched when first used, then
// kept in their own cache, which app updates leave alone. A new name only when an engine's version changes.
const ENGINES = 'bodice-engines-occt-1.2.1-pyodide-314.0.8-mediapipe-1.5.0';
const isEngine = (url) => /\/vendor\/(opencascade|pyodide|mediapipe)\//.test(new URL(url).pathname);
// Everything else that is downloaded on demand: the sealed notes files, the 3D person, three.js. App updates leave it alone too.
const DOWNLOADS = 'bodice-downloads-v1';
const USERS = 'notes/users.enc.json'; // who may open the app and the notes: the app publishes it on its own, so it is never checked against a version
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/styles.css', './css/tour.css',
  './js/app.js', './js/applock.js', './js/avatar.js', './js/backup.js', './js/brand.js', './js/cad.js', './js/cadworker.js', './js/calc.js',
  './js/codeserver.js', './js/colorpicker.js', './js/comic-art.js', './js/comic.js', './js/copies.js', './js/cutting.js', './js/day.js', './js/devicekey.js', './js/drape.js',
  './js/drapestyle.js', './js/drapeworker.js', './js/drafts.js', './js/draw.js', './js/dxf.js', './js/ebook.js', './js/facecloud.js', './js/facefit.js',
  './js/faceid.js', './js/facelive.js', './js/facematch.js', './js/facestore.js', './js/facetex.js', './js/faceworker.js', './js/geometry.js',
  './js/grading.js', './js/keybox.js', './js/kv.js', './js/look.js', './js/measures.js', './js/md.js', './js/offline.js', './js/ondemand.js', './js/owncopy.js', './js/pdf.js', './js/png.js', './js/profiles.js', './js/publish.js',
  './js/qrscan.js', './js/sealedbox.js', './js/skirt.js', './js/store.js', './js/studio.js', './js/studioui.js', './js/tag.js', './js/totp.js', './js/tour.js',
  './js/tt.js', './js/update.js', './js/vault.js', './js/version.js', './js/view3d.js', './js/styles/blazer.js', './js/styles/bodice.js', './js/styles/bustier.js',
  './js/styles/catalog.js', './js/styles/collars.js', './js/styles/draft.js', './js/styles/index.js', './js/styles/kids.js', './js/styles/ops.js',
  './js/styles/pants.js', './js/styles/skirts.js', './js/styles/skirts2.js', './js/styles/sleeves.js', './js/styles/stretch.js',
  './js/styles/variations.js',
  './js/studio/atelier-ui.js', './js/studio/audit.js', './js/studio/audit-ui.js', './js/studio/backup.js', './js/studio/belongs.js',
  './js/studio/books.js', './js/studio/books-ui.js', './js/studio/chart.js', './js/studio/clients-ui.js', './js/studio/closing.js',
  './js/studio/closing-ui.js', './js/studio/costing.js', './js/studio/costing-ui.js', './js/studio/dashboard-ui.js',
  './js/studio/delete-ui.js', './js/studio/designs-ui.js', './js/studio/devices-ui.js', './js/studio/draft-ui.js',
  './js/studio/drafted.js', './js/studio/drafting.js', './js/studio/expenses-ui.js', './js/studio/export.js', './js/studio/find.js',
  './js/studio/find-ui.js', './js/studio/fittings.js', './js/studio/growth-ui.js', './js/studio/inventory.js', './js/studio/kit.js',
  './js/studio/ledger.js', './js/studio/link.js', './js/studio/logsync.js', './js/studio/measures.js', './js/studio/message.js',
  './js/studio/money.js', './js/studio/money-ui.js', './js/studio/nav.js', './js/studio/orders-ui.js', './js/studio/org.js',
  './js/studio/org-ui.js', './js/studio/paper.js', './js/studio/people.js', './js/studio/period.js', './js/studio/photos.js',
  './js/studio/quote.js', './js/studio/quotes-ui.js', './js/studio/reconcile.js', './js/studio/reconcile-ui.js',
  './js/studio/records.js', './js/studio/recurring.js', './js/studio/recurring-ui.js', './js/studio/reports.js',
  './js/studio/reports-ui.js', './js/studio/rooms.js', './js/studio/joining.js', './js/studio/whose.js', './js/studio/roles.js', './js/studio/sales-ui.js', './js/studio/seal.js', './js/studio/self.js',
  './js/studio/session.js', './js/studio/settings.js', './js/studio/settings-ui.js', './js/studio/sheets.js',
  './js/studio/statement.js', './js/studio/statement-ui.js', './js/studio/stock-ui.js', './js/studio/store.js',
  './js/studio/sync.js', './js/studio/table.js', './js/studio/terms.js', './js/studio/today-ui.js', './js/studio/ui.js',
  './js/studio/units.js', './js/studio/versions.js', './js/studio/whole.js', './js/studio/word.js', './js/studio/words.js',
  './vendor/freesewing/core.js', './vendor/clipper2/clipper.js', './vendor/jsts/jsts.js', './vendor/qrcode/qrcode.js',
  './vendor/noble-hashes/_blake.js', './vendor/noble-hashes/_md.js', './vendor/noble-hashes/_u64.js', './vendor/noble-hashes/argon2.js',
  './vendor/noble-hashes/blake2.js', './vendor/noble-hashes/utils.js',
  './vendor/noble-ciphers/_arx.js', './vendor/noble-ciphers/_poly1305.js', './vendor/noble-ciphers/salsa.js', './vendor/noble-ciphers/utils.js',
  './icons/favicon.svg', './icons/apple-touch-icon.png', './icons/icon-192.png', // the large ones are for installing only: that needs the internet anyway
];

const BASE = new URL('./', self.location).pathname; // the app's folder on the site
/** A file's path in the app ('js/app.js'; the app's own address is 'index.html'), or null for anything outside it. */
function pathOf(url) {
  const u = new URL(url, self.location);
  return u.origin === self.location.origin && u.pathname.startsWith(BASE) ? u.pathname.slice(BASE.length) || 'index.html' : null;
}
const urlOf = (path) => new URL(path, self.location).href;
const SHELL = new Set(ASSETS.map(pathOf));
const cacheOf = (path) => (SHELL.has(path) ? CACHE : DOWNLOADS);
const isCode = (path) => /\.(html|js|css)$/.test(path); // never mixed between versions; other files are data
/**
 * The content a program file is asked for by: the hash in its address (`?v=`, put there by scripts/build-pages.mjs, so that
 * no browser goes on with an older copy), or null. A part asked for again after a failed load has more behind it.
 */
const contentOf = (url) => { const m = /\.(?:js|css)\?v=([^&?#]+)/.exec(url); return m ? decodeURIComponent(m[1]) : null; };

const MARK = 'x-bodice-hash'; // each kept file carries the hash of what it holds
async function digest(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', buf)).subarray(0, 12)));
}
const marked = (res, buf, hash) => new Response(buf, { headers: { 'content-type': res.headers.get('content-type') ?? 'application/octet-stream', [MARK]: hash } });

/** The copy of `path` in the cache `name`, only when it is the wanted one; one kept before 1.54 has no mark yet and gets it. */
async function held(name, path, want) {
  const c = await caches.open(name), hit = await c.match(urlOf(path));
  if (!hit) return null;
  if (hit.headers.has(MARK)) return hit.headers.get(MARK) === want ? hit : null;
  const buf = await hit.arrayBuffer(), res = marked(hit, buf, await digest(buf));
  await c.put(urlOf(path), res.clone());
  return res.headers.get(MARK) === want ? res : null;
}
/**
 * `path` from the network, only when it is the wanted one. It has an address of its own (`?v=` and its hash), so no older
 * copy on the way can answer for it; right after a deploy the site may still serve the old file, so it is asked 3 times.
 */
async function fetched(path, want) {
  for (let i = 0; ; i++) {
    const res = await fetch(`${urlOf(path)}?v=${encodeURIComponent(want)}${i ? `-${i}` : ''}`, { cache: i ? 'reload' : 'default' });
    if (res.ok) {
      const buf = await res.arrayBuffer(), hash = await digest(buf);
      if (hash === want) return marked(res, buf, hash);
    }
    if (i === 2) throw new Error(`${path} is not the one version ${VERSION} was published with`);
    await new Promise((ok) => { setTimeout(ok, 1000 * (i + 1)); });
  }
}

/** One file of the app into this version's cache: already there, unchanged since an older version, or from the network. */
async function bring(path, older) {
  const c = await caches.open(CACHE), want = HASHES[path];
  if (!want) { await c.add(new Request(urlOf(path), { cache: 'reload' })); return; }
  if (await held(CACHE, path, want)) return; // an earlier try got this far
  for (const name of older) {
    const same = await held(name, path, want);
    if (same) { await c.put(urlOf(path), same); return; }
  }
  await c.put(urlOf(path), await fetched(path, want));
}
// An update is whole or not installed at all: one file missing or not the right one fails it; the next check tries again and
// asks only for what is still missing. It then waits for the app to start it, except over a version before 1.54, whose page does not know how to.
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const older = (await caches.keys()).filter((n) => /^bodice-\d/.test(n) && n !== CACHE), queue = [...SHELL], failed = [];
    await Promise.all(Array.from({ length: 6 }, async () => { for (let p = queue.shift(); p; p = queue.shift()) await bring(p, older).catch((err) => failed.push(err)); }));
    if (failed.length) throw failed[0];
    // the approved devices (still encrypted): asked by the page before this worker runs, so kept here for its first offline start
    await caches.open(DOWNLOADS).then((c) => c.add(new Request(urlOf(USERS), { cache: 'no-cache' }))).catch(() => {});
    if (older.some((n) => Number(n.match(/^bodice-1\.(\d+)\./)?.[1]) < 54)) await self.skipWaiting();
  })());
});
self.addEventListener('message', (e) => {
  if (e.data?.type === 'version') e.ports[0]?.postMessage(VERSION); // the app says "new version" only when there is one
  if (e.data?.type === 'take-over') self.skipWaiting(); // the app is about to restart into this version
  if (e.data?.type === 'renew') e.waitUntil(renew());
});
/** The downloads kept on this device that this version changed, fetched again, so they work offline as it needs them. */
async function renew() {
  for (const r of await (await caches.open(DOWNLOADS)).keys()) {
    if (self.registration.waiting) return; // a newer version waits for this one to finish, and fetches its own
    const path = pathOf(r.url), want = HASHES[path];
    try { if (want && !(await held(DOWNLOADS, path, want))) await (await caches.open(DOWNLOADS)).put(r, await fetched(path, want)); } catch { return; } // offline: next time
  }
}
// The caches of this app only: other sites of the same GitHub Pages account keep theirs on the same origin.
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const n of await caches.keys()) if (n.startsWith('bodice-') && ![CACHE, ENGINES, DOWNLOADS].includes(n)) await caches.delete(n);
    if (BUILD) { // downloads that are no longer part of the site
      const c = await caches.open(DOWNLOADS);
      for (const r of await c.keys()) { const p = pathOf(r.url); if (!HASHES[p] && !p?.startsWith('notes/')) await c.delete(r); }
    }
    await self.clients.claim();
  })());
});

/** The newest copy from the server, kept for offline use; offline, the kept one (for the app's address, the app). */
async function fresh(e, path) {
  const c = await caches.open(cacheOf(path));
  try {
    const res = await fetch(e.request.url, { cache: 'no-cache', signal: e.request.signal });
    if (res.status === 200 && res.type === 'basic') e.waitUntil(c.put(urlOf(path), res.clone()).catch(() => {})); // never a 404 or an error over the kept copy
    return res;
  } catch {
    return (await c.match(urlOf(path))) ?? (e.request.mode === 'navigate' ? await caches.match(urlOf('index.html')) : null) ?? Response.error();
  }
}
/** A program file by a content this version does not have (a page of another version asks): exactly that one, or an error. */
async function exactly(e, path, want) {
  try { return await fetched(path, want); } catch { e.waitUntil(self.registration.update().catch(() => {})); return Response.error(); }
}
/** A file this version knows: the kept copy when it is the right one, else the network. `named`: asked for by its content. */
async function known(e, path, want, named) {
  const name = cacheOf(path), hit = await held(name, path, want);
  if (hit) return hit;
  const c = await caches.open(name);
  if (!isCode(path)) { // data, as it arrives; offline, an older copy is better than none
    try {
      const res = await fetch(`${urlOf(path)}?v=${encodeURIComponent(want)}`, { signal: e.request.signal }), copy = res.clone();
      if (res.ok) e.waitUntil(copy.arrayBuffer().then(async (buf) => c.put(urlOf(path), marked(res, buf, await digest(buf)))).catch(() => {}));
      return res;
    } catch { return (await c.match(urlOf(path))) ?? Response.error(); }
  }
  try {
    const res = await fetched(path, want);
    e.waitUntil(c.put(urlOf(path), res.clone()).catch(() => {}));
    return res;
  } catch {
    // Offline, or a newer version was published since. This version's own page never gets another version's code: it says
    // so, and the new version is on its way. With nothing of this version kept, the site's newest is taken whole.
    e.waitUntil(self.registration.update().catch(() => {}));
    return named || (await held(CACHE, 'index.html', HASHES['index.html'])) ? Response.error() : fresh(e, path);
  }
}
self.addEventListener('fetch', (e) => {
  const path = pathOf(e.request.url);
  // another site, or a question only the server can answer (About › Check for updates)
  if (e.request.method !== 'GET' || path === null || e.request.cache === 'no-store') return;
  if (isEngine(e.request.url)) { // these files never change under the same name
    e.respondWith(caches.open(ENGINES).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.status === 200 && res.type === 'basic') e.waitUntil(c.put(e.request, res.clone()));
      return res;
    }))));
    return;
  }
  const named = BUILD ? contentOf(e.request.url) : null, want = HASHES[path];
  e.respondWith(named && named !== want ? exactly(e, path, named) : want ? known(e, path, want, !!named) : fresh(e, path));
});
