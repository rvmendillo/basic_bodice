// Everything the app can download, kept offline: the app itself is precached by the service worker (sw.js) at install;
// these are the files it otherwise fetches only when first used. Fetching them through the service worker stores them:
// the CAD engines in their own cache (kept across app updates), the class notes (still encrypted) in the app's cache.
import { WHEELS } from './cad.js';
import { HAIRSTYLES } from './look.js';

/**
 * What can be downloaded for offline use, in packages that can each be downloaded or removed on their own (About ›
 * Downloads): { id, name, about, mb (about how much, checked by tests/offline.test.mjs), files }.
 */
export const PACKAGES = Object.freeze([
  { id: 'notes', name: 'Class notes', about: 'Typed notes and photos, still encrypted', mb: 2.7, files: ['notes/users.enc.json', 'notes/notes.enc.json', 'vendor/qrcode/qrcode.js', 'js/publish.js'] },
  { id: 'voice', name: 'Book voice', about: 'The notes read aloud, still encrypted', mb: 13, files: ['notes/voice.enc.json'] },
  { id: 'comic', name: 'Comic', about: 'Mika and Tala\'s story, with their voices, still encrypted', mb: 17.2, files: ['notes/comic.enc.json', 'js/comic.js', 'js/comic-art.js'] },
  { id: 'styles', name: 'Styles', about: 'Every style beyond the basic blocks, and styles in 3D', mb: 0.2,
    files: ['js/styles/draft.js', 'js/styles/skirts.js', 'js/styles/skirts2.js', 'js/styles/bodice.js', 'js/styles/blazer.js', 'js/styles/sleeves.js', 'js/styles/collars.js', 'js/styles/pants.js', 'js/styles/bustier.js', 'js/styles/stretch.js', 'js/styles/kids.js', 'js/styles/variations.js', 'js/drapestyle.js'] },
  { id: 'studio', name: 'TDR Studio', about: 'Clients, costing, orders and accounts (your records stay on this device, encrypted)', mb: 0.05,
    files: ['js/studio/ui.js', 'js/studio/money.js', 'js/studio/units.js', 'js/studio/costing.js', 'js/studio/inventory.js', 'js/studio/store.js', 'js/studio/roles.js', 'js/studio/sync.js', 'js/studio/ledger.js', 'js/studio/quote.js', 'js/studio/kit.js', 'js/studio/quotes-ui.js', 'js/studio/link.js', 'js/studio/devices-ui.js', 'js/studio/more-ui.js', 'js/studio/reports.js'] },
  { id: 'tour', name: 'Tour', about: 'The guided tour and How to use', mb: 0.01, files: ['js/tour.js', 'css/tour.css'] },
  { id: 'person', name: '3D person', about: 'The bodies (adults and children), 65 hairstyles, face shapes, teeth and textures for View in 3D', mb: 23.3,
    files: ['vendor/three/three.js', 'js/drape.js', 'js/drapeworker.js', 'assets/avatar.bin', 'assets/parts.bin', 'assets/face-landmarks.json', 'assets/skin-female.webp', 'assets/skin-male.webp',
      'assets/eyes.webp', 'assets/eyebrows.webp', 'assets/eyelashes.webp',
      'assets/arkit.bin', 'assets/avatar-kids.bin', 'assets/face-extra.bin', 'assets/mouth.bin', 'assets/teeth.webp', 'assets/tongue.webp', 'js/facelive.js', 'js/studio.js', 'js/studioui.js', ...Object.keys(HAIRSTYLES).flatMap((h) => [`assets/hair-${h}.bin`, `assets/hair-${h}.webp`])] },
  { id: 'face', name: 'Match my face', about: 'The face model, on this device only', mb: 18,
    files: ['js/facematch.js', 'js/facefit.js', 'js/facetex.js', 'js/facestore.js', 'js/faceworker.js', 'js/facecloud.js', 'vendor/mediapipe/vision.js', 'vendor/mediapipe/vision_wasm_internal.js',
      'vendor/mediapipe/vision_wasm_internal.wasm', 'vendor/mediapipe/face_landmarker.task', 'vendor/mediapipe/hair_segmenter.task'] },
  { id: 'cad', name: 'Full CAD check', about: 'OpenCascade and ezdxf, kept across app updates', mb: 40.2,
    files: ['js/cad.js', 'js/cadworker.js', 'vendor/opencascade/replicad_single.js', 'vendor/opencascade/replicad_single.wasm',
      'vendor/pyodide/pyodide.mjs', 'vendor/pyodide/pyodide.asm.mjs', 'vendor/pyodide/pyodide.asm.wasm', 'vendor/pyodide/python_stdlib.zip', 'vendor/pyodide/pyodide-lock.json',
      ...WHEELS.map((w) => `vendor/pyodide/wheels/${w}`)] },
]);
export const OFFLINE_FILES = Object.freeze(PACKAGES.flatMap((p) => p.files));
/** About how much space everything takes, in MB (the packages added up; checked against the files by the tests). */
export const OFFLINE_MB = 115; // keep `about N MB` in index.html and the user guide in step

/**
 * Fetch every file (through the service worker, which stores it), `parallel` at a time (6: the browsers' connections
 * per host). `onProgress(done, total)` after each file. Returns { ok, failed: [paths] }; a failure does not stop the
 * others.
 */
export async function downloadAll(base, { fetchFn = fetch, onProgress = () => {}, files = OFFLINE_FILES, parallel = 6 } = {}) {
  const failed = [], queue = [...files];
  let done = 0;
  const worker = async () => {
    for (let f = queue.shift(); f !== undefined; f = queue.shift()) {
      try {
        const res = await fetchFn(new URL(f, base), { cache: 'no-cache' });
        if (!res.ok) throw new Error(String(res.status));
        await res.arrayBuffer(); // the whole body, so the service worker has stored all of it
      } catch { failed.push(f); }
      onProgress(++done, files.length);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, files.length)) }, worker));
  return { ok: failed.length === 0, failed: files.filter((f) => failed.includes(f)) }; // in the list's order
}

/**
 * Keep the offline copy whole on its own (auto-download and auto-update): when downloads are on and the connection is
 * not metered (Save-Data off, not 2G), fetch the files not yet stored, or all of them after an update (`version`
 * differs from the last one fetched). `store` keeps { on, version }. Returns what was fetched, or null when skipped.
 */
export async function autoDownload(base, version, { store, connection = globalThis.navigator?.connection, cachesApi = globalThis.caches, fetchFn = fetch } = {}) {
  const was = store.get() ?? {};
  if (!was.on || !cachesApi || connection?.saveData || /2g/.test(connection?.effectiveType ?? '')) return null;
  const files = [];
  for (const f of OFFLINE_FILES) if (was.version !== version || !(await cachesApi.match(new URL(f, base).href, { ignoreSearch: true }))) files.push(f);
  const r = await downloadAll(base, { fetchFn, files });
  if (r.ok) store.set({ ...was, version });
  return { ...r, count: files.length, updated: was.version !== version }; // updated: a new version's files, not just missing ones
}

/** How many of the files (all, or a package's) are stored: { stored, total }. */
export async function offlineStatus(base, cachesApi = globalThis.caches, files = OFFLINE_FILES) {
  if (!cachesApi) return { stored: 0, total: files.length };
  let stored = 0;
  for (const f of files) if (await cachesApi.match(new URL(f, base).href, { ignoreSearch: true })) stored++;
  return { stored, total: files.length };
}
/** Remove files (a package's) from every cache the app keeps; they download again when next used. Returns how many went. */
export async function removeFiles(base, files, cachesApi = globalThis.caches) {
  if (!cachesApi) return 0;
  let gone = 0;
  for (const name of await cachesApi.keys()) {
    const c = await cachesApi.open(name);
    for (const f of files) if (await c.delete(new URL(f, base).href, { ignoreSearch: true })) gone++;
  }
  return gone;
}
