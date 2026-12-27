const VERSION = '1.52.0'; // keep in step with js/version.js and package.json
const CACHE = `bodice-${VERSION}`;
// The Full CAD check's engines (about 60 MB unpacked, 17 MB to download) are not precached: fetched when first used, then
// kept in their own cache, which app updates leave alone. A new name only when an engine's version changes.
const ENGINES = 'bodice-engines-occt-1.2.1-pyodide-314.0.8-mediapipe-1.5.0';
const isEngine = (url) => /\/vendor\/(opencascade|pyodide|mediapipe)\//.test(new URL(url).pathname);
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './js/app.js', './js/cutting.js', './js/calc.js', './js/skirt.js', './js/draw.js', './js/pdf.js', './js/png.js', './js/version.js', './js/store.js', './js/profiles.js', './js/brand.js', './js/vault.js', './js/md.js', './js/faceid.js', './js/totp.js', './js/codeserver.js', './js/tag.js', './js/tt.js', './js/applock.js', './js/backup.js', './js/dxf.js', './js/geometry.js', './js/ebook.js', './js/cad.js', './js/cadworker.js', './js/offline.js', './js/avatar.js', './js/view3d.js', './js/devicekey.js', './js/grading.js', './js/look.js', './js/colorpicker.js', './js/facelive.js', './js/styles/ops.js', './js/styles/index.js', './js/styles/catalog.js', './vendor/freesewing/core.js', './vendor/clipper2/clipper.js', './vendor/jsts/jsts.js',
  './vendor/noble-hashes/argon2.js', './vendor/noble-hashes/blake2.js', './vendor/noble-hashes/_blake.js', './vendor/noble-hashes/_md.js',
  './vendor/noble-hashes/_u64.js', './vendor/noble-hashes/utils.js',
  './icons/favicon.svg',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png',
];
// Downloads (About › Downloads) that are data, not code: the sealed notes files, the 3D person and three.js. Kept in their
// own cache, which app updates leave alone; network first, so a newer file still replaces the stored one.
const DOWNLOADS = 'bodice-downloads-v1';
const isDownload = (url) => /\/(notes\/[a-z-]+\.enc\.json|assets\/|vendor\/three\/)/.test(new URL(url).pathname);
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(ASSETS);
    // Code downloaded under an earlier version (styles, comic, Match my face, CAD) comes again in this version's form,
    // so an update keeps it working offline instead of dropping it or mixing old and new code.
    for (const k of (await caches.keys()).filter((n) => n.startsWith('bodice-1') && n !== CACHE)) {
      for (const req of await (await caches.open(k)).keys()) if (new URL(req.url).pathname.includes('/js/')) await c.add(req.url).catch(() => {});
    }
  }).then(() => self.skipWaiting()));
});
// The app asks which version this worker is, so it says "new version" only when there is one (a worker replaced
// with the same version, after a redeploy or a browser clean-up, is not an update).
self.addEventListener('message', (e) => { if (e.data?.type === 'version') e.ports[0]?.postMessage(VERSION); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== ENGINES && k !== DOWNLOADS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), cache fallback (so it works offline). The class notes (notes/*.enc.json) are not
// precached: they are cached here once fetched (in DOWNLOADS, kept across updates). Offline, only a page load falls back to the app; a missing file fails.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (isEngine(e.request.url)) { // cache first: these files never change under the same name
    e.respondWith(caches.open(ENGINES).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.status === 200 && res.type === 'basic') e.waitUntil(c.put(e.request, res.clone()));
      return res;
    }))));
    return;
  }
  e.respondWith(
    fetch(e.request).then((res) => {
      // Cache only complete, successful same-origin responses: a 404/5xx must never replace the offline copy.
      if (res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        // waitUntil: keep the worker alive until a large body (the 17 MB comic) is fully stored
        e.waitUntil(caches.open(isDownload(e.request.url) ? DOWNLOADS : CACHE).then((c) => c.put(e.request, copy)).catch(() => {}));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })
      .then((r) => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
