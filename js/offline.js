// What the app can download, kept offline. The app itself (all its code and styles) is stored by the service worker (sw.js)
// when it installs; these are the large files it otherwise fetches only when first used. Fetching them through the
// service worker stores them, in caches that app updates leave alone.
import { WHEELS } from './cad.js';
import { HAIRSTYLES } from './look.js';

/**
 * What can be downloaded for offline use, in packages that can each be downloaded or removed on their own (About ›
 * Downloads): { id, name, about, mb (about how much, checked by tests/offline.test.mjs), files }.
 */
export const PACKAGES = Object.freeze([
  { id: 'notes', name: 'Class notes', about: 'Typed notes and photos, still encrypted', mb: 2.9, files: ['notes/users.enc.json', 'notes/notes.enc.json', 'vendor/jsqr/jsqr.js'] }, // jsQR: reads a registration's QR code
  { id: 'voice', name: 'Book voice', about: 'The notes read aloud, still encrypted', mb: 13, files: ['notes/voice.enc.json'] },
  { id: 'comic', name: 'Comic', about: 'Mika and Tala\'s story, with their voices, still encrypted', mb: 17.2, files: ['notes/comic.enc.json'] },
  { id: 'person', name: '3D person', about: 'The bodies (adults and children), 65 hairstyles, face shapes, teeth and textures for View in 3D', mb: 23.3,
    files: ['vendor/three/three.js', 'assets/avatar.bin', 'assets/parts.bin', 'assets/face-landmarks.json', 'assets/skin-female.webp', 'assets/skin-male.webp',
      'assets/eyes.webp', 'assets/eyebrows.webp', 'assets/eyelashes.webp', 'assets/arkit.bin', 'assets/avatar-kids.bin', 'assets/face-extra.bin', 'assets/mouth.bin',
      'assets/teeth.webp', 'assets/tongue.webp', ...Object.keys(HAIRSTYLES).flatMap((h) => [`assets/hair-${h}.bin`, `assets/hair-${h}.webp`])] },
  { id: 'face', name: 'Match my face', about: 'The face model, on this device only', mb: 18,
    files: ['vision.js', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'face_landmarker.task', 'hair_segmenter.task'].map((f) => `vendor/mediapipe/${f}`) },
  { id: 'cad', name: 'Full CAD check', about: 'OpenCascade and ezdxf, kept across app updates', mb: 40.2,
    files: ['vendor/opencascade/replicad_single.js', 'vendor/opencascade/replicad_single.wasm', 'vendor/pyodide/pyodide.mjs', 'vendor/pyodide/pyodide.asm.mjs',
      'vendor/pyodide/pyodide.asm.wasm', 'vendor/pyodide/python_stdlib.zip', 'vendor/pyodide/pyodide-lock.json', ...WHEELS.map((w) => `vendor/pyodide/wheels/${w}`)] },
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
