// The face texture made from a photo, kept only on this device: encrypted (AES-256-GCM) under a key derived from this
// device's own non-extractable key (js/devicekey.js), in this device's IndexedDB, which iCloud does not sync. It is never
// put in a backup, an export or a share link, and "Delete face" removes it. The 1:1 face offsets are kept the same way. The photo itself is never kept.
import { deviceKey } from './devicekey.js';

const INFO = new TextEncoder().encode('Basic Bodice Block face texture v1');
const DB = 'bodice-face', STORE = 'faces';

function idbStore(idb = globalThis.indexedDB) {
  const settle = (r) => new Promise((resolve, reject) => { r.onsuccess = r.onerror = () => (r.error ? reject(r.error) : resolve(r.result)); });
  const run = async (mode, fn) => {
    const open = idb.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    const db = await settle(open);
    try { return await settle(fn(db.transaction(STORE, mode).objectStore(STORE))); } finally { db.close(); }
  };
  return { get: (k) => run('readonly', (s) => s.get(k)), put: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
}
let store = null;
/** Tests: another store ({ get, put, del }), or the IndexedDB one again with null. */
export function useFaceStore(s) { store = s; }
const db = () => store ?? idbStore();

async function aesKey() {
  const { key } = await deviceKey();
  const raw = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: INFO }, key, 256)); // the device key derives bits only
  try { return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); } finally { raw.fill(0); }
}
/** Keep `bytes` (the face texture, e.g. WebP) for profile `id`, encrypted; bound (AES-GCM additional data) to its record `key`. */
export async function saveFace(id, bytes, key = id) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(key) }, await aesKey(), bytes));
  await db().put(key, { v: 1, iv, data });
}
/** The face texture for profile `id` (bytes), or null if there is none or it cannot be opened on this device. */
export async function loadFace(id, key = id) {
  const rec = await db().get(key);
  if (!rec) return null;
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: new TextEncoder().encode(key) }, await aesKey(), rec.data)); } catch { return null; }
}
/** Keep the 1:1 face offsets (packExact bytes) for profile `id`, encrypted the same way, beside the texture. */
export const saveFaceShape = (id, bytes) => saveFace(id, bytes, `${id}:shape`);
/** The 1:1 face offsets for profile `id` (bytes), or null. */
export const loadFaceShape = (id) => loadFace(id, `${id}:shape`);
/** Keep the photo's expression (ARKit shape weights, story 10.9) for profile `id`, encrypted the same way. */
export const saveFaceExpression = (id, weights) => saveFace(id, new TextEncoder().encode(JSON.stringify(weights)), `${id}:expr`);
/** The photo's expression for profile `id` ({ name: 0..1 }), or null. */
export async function loadFaceExpression(id) {
  const b = await loadFace(id, `${id}:expr`);
  try { const o = b && JSON.parse(new TextDecoder().decode(b)); return o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[a-zA-Z]{3,24}$/.test(k) && Number.isFinite(v) && v >= 0 && v <= 1)) : null; } catch { return null; }
}
/** Remove the face texture, the face offsets and the expression for profile `id`. */
export const deleteFace = async (id) => { await db().del(id); await db().del(`${id}:shape`); await db().del(`${id}:expr`); };
