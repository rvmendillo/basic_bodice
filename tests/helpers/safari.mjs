// What Safari does to a key kept in IndexedDB (WebKit bug 328001): a record with an X25519 key in it is read back as nothing.
const isX25519 = (v) => v instanceof CryptoKey && v.algorithm.name === 'X25519';
/** Whether there is such a key anywhere in `v`. */
export const holdsX25519 = (v) => isX25519(v) || (!!v && typeof v === 'object' && !ArrayBuffer.isView(v) && !(v instanceof CryptoKey) && Object.values(v).some(holdsX25519));
/** A small key-value store that loses them, as Safari's does once the app was closed. */
export function safariKv() {
  const m = new Map();
  return { get: async (k) => { const v = m.get(k); return holdsX25519(v) ? null : structuredClone(v); }, put: async (k, v) => { m.set(k, structuredClone(v)); } };
}
