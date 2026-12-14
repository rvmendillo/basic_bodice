import { test } from 'node:test';
import assert from 'node:assert/strict';

let n = 0;
/** store.js probes localStorage once, when it is imported: import a fresh copy that sees `ls` (a getter when a function). */
async function freshStore(ls) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...(typeof ls === 'function' ? { get: ls } : { value: ls, writable: true }) });
  try {
    return await import(`../js/store.js?t=${n++}`);
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage;
  }
}
/** In-memory Storage. full(key): setItem throws a quota error for that key. */
function fakeStorage({ full = () => false, unreadable = false } = {}) {
  const m = new Map();
  return {
    m,
    getItem: (k) => { if (unreadable) throw new DOMException('denied', 'SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (full(k)) throw new DOMException('full', 'QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

test('store: JSON saved to and read from localStorage; the probe leaves nothing behind', async () => {
  const ls = fakeStorage();
  const s = await freshStore(ls);
  assert.equal(s.storageAvailable(), true);
  assert.equal(ls.m.size, 0);
  assert.equal(s.writeJSON('k', { a: [1, 'b'] }), true);
  assert.equal(ls.m.get('k'), '{"a":[1,"b"]}');
  assert.deepEqual(s.readJSON('k'), { a: [1, 'b'] });
  assert.equal(s.readJSON('none'), null);
  assert.equal(s.readJSON('none', 7), 7);
});

test('store: corrupt JSON or unreadable storage gives the fallback', async () => {
  const ls = fakeStorage();
  const s = await freshStore(ls);
  ls.m.set('bad', '{oops');
  assert.equal(s.readJSON('bad', 'fallback'), 'fallback');
  const locked = await freshStore(fakeStorage({ unreadable: true }));
  assert.equal(locked.storageAvailable(), true, 'writes still work');
  assert.equal(locked.readJSON('k', 'fallback'), 'fallback');
});

test('store: a full storage refuses the write (false), nothing throws', async () => {
  const s = await freshStore(fakeStorage({ full: (k) => k !== '__bodice_probe' }));
  assert.equal(s.storageAvailable(), true);
  assert.equal(s.writeJSON('k', [1]), false);
});

test('store: without storage (missing, blocked, probe refused) values live in memory for the visit', async () => {
  const blocked = () => { throw new DOMException('denied', 'SecurityError'); };
  for (const ls of [undefined, null, blocked, fakeStorage({ full: () => true })]) {
    const s = await freshStore(ls);
    assert.equal(s.storageAvailable(), false);
    assert.equal(s.readJSON('k', 'fallback'), 'fallback');
    assert.equal(s.writeJSON('k', { b: 2 }), false);
    assert.deepEqual(s.readJSON('k'), { b: 2 });
    assert.equal(s.readJSON('other', 'fallback'), 'fallback');
  }
});
