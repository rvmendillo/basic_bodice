// This device's own key: never leaves the device. iCloud Keychain syncs passkeys to every device on an Apple ID, so a
// passkey alone cannot tell this iPhone from the owner's iPad. Each approval is therefore bound to a device key too: a
// WebCrypto key made non-extractable (the browser uses it, nobody can read it out, not even this app) and kept in this
// device's IndexedDB, which iCloud does not sync. Face ID on another device with the same synced passkey cannot open an
// entry approved here; this key without Face ID cannot either. Clearing the app's website data loses it: approve again.

const INFO = new TextEncoder().encode('Basic Bodice Block device key v1');
const DB = 'bodice-device', STORE = 'keys';
let slot = 'device'; // one per device; tests use others to stand for several devices in one browser

/** The IndexedDB slot (tests pass their own { get, put }). */
function idbStore(idb = globalThis.indexedDB) {
  // One handler for success and failure: an IndexedDB request has finished either way when it runs.
  const settle = (r) => new Promise((resolve, reject) => { r.onsuccess = r.onerror = () => (r.error ? reject(r.error) : resolve(r.result)); });
  const run = async (mode, fn) => {
    const open = idb.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    const db = await settle(open);
    try { return await settle(fn(db.transaction(STORE, mode).objectStore(STORE))); } finally { db.close(); }
  };
  return { get: () => run('readonly', (s) => s.get(slot)), put: (v) => run('readwrite', (s) => s.put(v, slot)) };
}

let store = null, cached = null;
/** Tests: act as the device named `name` (each name keeps its own key). */
export function useDeviceSlot(name) { slot = name; cached = null; }
/** Use another store (tests), or the default IndexedDB one again with `null`. */
export function useDeviceStore(s) { store = s; cached = null; }

const b64 = (b) => btoa(String.fromCharCode(...b));
/** This device's key, made on first use: { id (public, base64), key (CryptoKey, not extractable) }. */
export async function deviceKey() {
  if (cached) return cached;
  if (!store && !globalThis.indexedDB) throw new Error('This browser cannot keep a key for this device.');
  const s = store ?? idbStore();
  let rec = await s.get();
  if (!rec) {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    rec = { id: b64(crypto.getRandomValues(new Uint8Array(16))), key: await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits']) };
    raw.fill(0);
    await s.put(rec);
  }
  cached = rec;
  return rec;
}

/** 32 bytes from this device's key, to join to a passkey's secret. */
export async function deviceSecret(key) {
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: INFO }, key, 256));
}
