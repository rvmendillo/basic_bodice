const VERSION = '1.32.0'; // keep in step with js/version.js and package.json
const CACHE = `bodice-${VERSION}`;
// The Full CAD check's engines (about 60 MB unpacked, 17 MB to download) are not precached: fetched when first used, then
// kept in their own cache, which app updates leave alone. A new name only when an engine's version changes.
const ENGINES = 'bodice-engines-occt-1.2.1-pyodide-314.0.8-mediapipe-1.5.0';
const isEngine = (url) => /\/vendor\/(opencascade|pyodide|mediapipe)\//.test(new URL(url).pathname);
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './js/app.js', './js/calc.js', './js/skirt.js', './js/draw.js', './js/pdf.js', './js/png.js', './js/version.js', './js/store.js', './js/profiles.js', './js/brand.js', './js/vault.js', './js/md.js', './js/faceid.js', './js/totp.js', './js/codeserver.js', './js/tag.js', './js/tt.js', './js/applock.js', './js/backup.js', './js/dxf.js', './js/geometry.js', './js/ebook.js', './js/comic.js', './js/comic-art.js', './js/cad.js', './js/cadworker.js', './js/offline.js', './js/avatar.js', './js/drape.js', './js/drapestyle.js', './js/drapeworker.js', './js/view3d.js', './js/devicekey.js', './js/look.js', './js/colorpicker.js', './js/facefit.js', './js/facetex.js', './js/facestore.js', './js/faceworker.js', './js/styles/ops.js', './js/styles/skirts.js', './js/styles/skirts2.js', './js/styles/index.js', './js/styles/bodice.js', './js/styles/blazer.js', './js/styles/sleeves.js', './js/styles/collars.js', './vendor/freesewing/core.js', './vendor/clipper2/clipper.js', './vendor/jsts/jsts.js',
  './vendor/noble-hashes/argon2.js', './vendor/noble-hashes/blake2.js', './vendor/noble-hashes/_blake.js', './vendor/noble-hashes/_md.js',
  './vendor/noble-hashes/_u64.js', './vendor/noble-hashes/utils.js', './vendor/qrcode/qrcode.js',
  './icons/favicon.svg',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== ENGINES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), cache fallback (so it works offline). The class notes (notes/notes.enc.json) are not
// precached: they are cached here once fetched. Offline, only a page load falls back to the app; a missing file fails.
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
        // waitUntil: keep the worker alive until a large body (the 4.7 MB class notes) is fully stored
        e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })
      .then((r) => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
