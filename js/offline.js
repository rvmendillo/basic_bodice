// Everything the app can download, kept offline: the app itself is precached by the service worker (sw.js) at install;
// these are the files it otherwise fetches only when first used. Fetching them through the service worker stores them:
// the CAD engines in their own cache (kept across app updates), the class notes (still encrypted) in the app's cache.
import { WHEELS } from './cad.js';

export const OFFLINE_FILES = Object.freeze([
  'notes/notes.enc.json',
  'js/cad.js', 'js/cadworker.js',
  'assets/avatar.bin', 'vendor/three/three.js', // the 3D view
  'vendor/opencascade/replicad_single.js', 'vendor/opencascade/replicad_single.wasm',
  'vendor/pyodide/pyodide.mjs', 'vendor/pyodide/pyodide.asm.mjs', 'vendor/pyodide/pyodide.asm.wasm',
  'vendor/pyodide/python_stdlib.zip', 'vendor/pyodide/pyodide-lock.json',
  ...WHEELS.map((w) => `vendor/pyodide/wheels/${w}`),
]);
/** About how much space it takes, in MB (checked against the files by tests/offline.test.mjs). */
export const OFFLINE_MB = 49;

/**
 * Fetch every file (through the service worker, which stores it). `onProgress(done, total)` after each file.
 * Returns { ok, failed: [paths] }; a failure does not stop the others.
 */
export async function downloadAll(base, { fetchFn = fetch, onProgress = () => {} } = {}) {
  const failed = [];
  let done = 0;
  for (const f of OFFLINE_FILES) {
    try {
      const res = await fetchFn(new URL(f, base), { cache: 'no-cache' });
      if (!res.ok) throw new Error(String(res.status));
      await res.arrayBuffer(); // the whole body, so the service worker has stored all of it
    } catch { failed.push(f); }
    onProgress(++done, OFFLINE_FILES.length);
  }
  return { ok: failed.length === 0, failed };
}

/** How many of the files are stored: { stored, total }. */
export async function offlineStatus(base, cachesApi = globalThis.caches) {
  if (!cachesApi) return { stored: 0, total: OFFLINE_FILES.length };
  let stored = 0;
  for (const f of OFFLINE_FILES) if (await cachesApi.match(new URL(f, base).href, { ignoreSearch: true })) stored++;
  return { stored, total: OFFLINE_FILES.length };
}
