// A small key-value store in IndexedDB, for what this device keeps that is no record: the Studio's place, keys and sync
// (js/studio/link.js), and what went to GitHub of a person's own copy (js/copies.js).

/** The store of database `name`: { get(k), put(k, v), drop(k) }, each in a transaction of its own. */
export function kv(name, idb = globalThis.indexedDB) {
  const run = (mode, fn) => new Promise((ok, no) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = r.onerror = () => {
      if (r.error) { no(r.error); return; }
      const db = r.result, t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
      t.oncomplete = t.onerror = () => { db.close(); if (t.error) no(t.error); else ok(q.result); };
    };
  });
  return { get: (k) => run('readonly', (s) => s.get(k)), put: (k, v) => run('readwrite', (s) => s.put(v, k)), drop: (k) => run('readwrite', (s) => s.delete(k)) };
}
/** The same, in memory (tests). */
export function memoryKv() { const m = new Map(); return { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, drop: async (k) => { m.delete(k); } }; }
