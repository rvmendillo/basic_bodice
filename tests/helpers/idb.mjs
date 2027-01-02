// A small stand-in for IndexedDB (the parts idbBackend in js/studio/store.js uses), so that its path runs in the unit tests
// too; the browser tests run the real one. Keys are in IndexedDB's order (numbers before texts); transactions run one after
// the other, and what one writes is there only once it is complete: one that fails leaves everything as it was.
const before = (a, b) => (typeof a === typeof b ? a < b : typeof a === 'number');
globalThis.IDBKeyRange ??= {
  bound: (a, b) => (k) => !before(k, a) && !before(b, k), lowerBound: (a) => (k) => !before(k, a), upperBound: (b, open) => (k) => (open ? before(k, b) : !before(b, k)),
};
const within = (range) => (typeof range === 'function' ? range : (k) => range === undefined || k === range);

/** `fails`: what every transaction that writes ends with. `dbs`: the databases, to look at (name → { stores: Map }). */
export function fakeIdb({ fails = null } = {}) {
  const dbs = new Map();
  const database = () => {
    const db = { stores: new Map(), close() {}, createObjectStore(n, { keyPath = null, autoIncrement = false } = {}) { db.stores.set(n, { keyPath, autoIncrement, rows: new Map() }); } };
    let turn = Promise.resolve();
    db.transaction = (names, mode) => {
      const t = { error: null }, copies = new Map(), waiting = [];
      let open = 0, going = false, finish;
      const mine = turn;
      turn = new Promise((ok) => { finish = ok; });
      const end = () => {
        if (open || waiting.length || !finish) return;
        const done = finish; finish = null;
        if (fails && mode === 'readwrite') t.error = fails; else for (const [n, rows] of copies) db.stores.get(n).rows = rows;
        if (t.error) t.onabort?.(); else t.oncomplete?.();
        done();
      };
      const run = ([q, fn]) => { open++; queueMicrotask(() => { q.result = fn(); q.onsuccess?.(); open--; setTimeout(end, 0); }); };
      const ask = (fn) => { const q = { result: undefined }; if (going) run([q, fn]); else waiting.push([q, fn]); return q; };
      mine.then(() => { for (const n of [names].flat()) copies.set(n, new Map(db.stores.get(n).rows)); going = true; waiting.splice(0).forEach(run); setTimeout(end, 0); });
      t.objectStore = (n) => {
        const { keyPath, autoIncrement } = db.stores.get(n), keys = (range) => [...copies.get(n).keys()].filter(within(range)).sort((a, b) => (before(a, b) ? -1 : 1)), value = (k) => structuredClone(copies.get(n).get(k));
        const put = (v, k) => { const key = keyPath ? v[keyPath] : k ?? (autoIncrement ? Math.max(0, ...keys().filter((x) => typeof x === 'number')) + 1 : undefined); copies.get(n).set(key, structuredClone(v)); return key; };
        return {
          get: (k) => ask(() => value(k)), put: (v, k) => ask(() => put(v, k)), delete: (range) => ask(() => { for (const k of keys(range)) copies.get(n).delete(k); }),
          getAll: (range) => ask(() => keys(range).map(value)), getAllKeys: (range) => ask(() => keys(range)),
          openCursor: (range, direction) => ask(() => { const all = keys(range), key = direction === 'prev' ? all.at(-1) : all[0]; return key === undefined ? null : { key, value: value(key) }; }),
        };
      };
      return t;
    };
    return db;
  };
  return {
    dbs,
    open(name) {
      const r = { result: null, error: null };
      queueMicrotask(() => {
        const fresh = !dbs.has(name);
        if (fresh) dbs.set(name, database());
        r.result = dbs.get(name);
        if (fresh) r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
}
