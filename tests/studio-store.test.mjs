// The Studio's record store (story 11.0 G3–G5, spec studio-data): sealed records, versions, audit, archive and undo,
// finance sealed apart. Made-up atelier data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey, scopeOf, sealFields, openFields, TYPES, SCOPES, idbBackend } from '../js/studio/store.js';

const keys = async () => ({ studio: await newScopeKey(), finance: await newScopeKey() });

test('a client is one sealed record, version 1, with an audit entry; nothing readable in the clear', async () => {
  const k = await keys(), be = memoryBackend(), st = openStore({ backend: be, keys: k, user: 'Ana' });
  const c = await st.create('client', { name: 'Made-up Client', phone: '0917 000 0000' });
  const raw = await be.get(c.id);
  assert.equal(raw.v, 1); assert.equal(raw.scope, 'studio'); assert.ok(!JSON.stringify(raw).includes('Made-up'), 'fields sealed');
  assert.equal((await st.get(c.id)).name, 'Made-up Client');
  const log = await st.audit();
  assert.deepEqual(log.map((e) => [e.action, e.type, e.user, e.v]), [['create', 'client', 'Ana', 1]]);
  assert.ok(!JSON.stringify(log).includes('Made-up'), 'the audit names the change, never the fields');
});
test('updates make new versions; a sealed body cannot be moved to another record', async () => {
  const k = await keys(), be = memoryBackend(), st = openStore({ backend: be, keys: k });
  const a = await st.create('client', { name: 'A', notes: 'x' }), b = await st.create('client', { name: 'B' });
  const a2 = await st.update(a.id, { notes: 'y' });
  assert.equal(a2.v, 2); assert.equal(a2.name, 'A'); assert.equal(a2.notes, 'y');
  const ra = await be.get(a.id), rb = await be.get(b.id);
  await assert.rejects(openFields(k.studio, { ...rb, body: ra.body }), 'bound to its own id');
  await assert.rejects(st.update('nope', {}), /No record nope/);
});
test('delete archives: kept with its history, hidden from the list, Undo restores it', async () => {
  const st = openStore({ keys: await keys() });
  const m = await st.create('material', { name: 'Chiffon, made-up' });
  await st.archive(m.id);
  assert.deepEqual((await st.list('material')).length, 0); assert.equal((await st.list('material', { archived: true })).length, 1);
  await st.restore(m.id);
  assert.equal((await st.list('material'))[0].name, 'Chiffon, made-up');
  assert.deepEqual((await st.audit()).map((e) => e.action), ['create', 'archive', 'restore']);
  await assert.rejects(st.archive('x'), /No record/); await assert.rejects(st.restore('x'), /No record/);
});
test('finance is sealed apart: a role without the finance key cannot read or write it', async () => {
  const k = await keys(), be = memoryBackend(), owner = openStore({ backend: be, keys: k });
  const q = await owner.create('quotation', { total: '19001.25', client: 'c1' }); await owner.create('client', { name: 'C' });
  const seamstress = openStore({ backend: be, keys: { studio: k.studio } });
  assert.equal(await seamstress.get(q.id), null); assert.equal((await seamstress.list('quotation')).length, 0);
  assert.equal((await seamstress.list('client')).length, 1);
  await assert.rejects(seamstress.create('payment', { amount: '1' }), /cannot see payment/);
  assert.equal(scopeOf('rate'), 'finance'); assert.throws(() => scopeOf('song'), /Not a Studio record type/);
  assert.ok(Object.values(TYPES).every((s) => SCOPES.includes(s)));
  assert.equal(await owner.get('missing'), null);
});
test('seal and open round trip', async () => {
  const k = await newScopeKey(), rec = { id: 'r', type: 'design' };
  assert.deepEqual(await openFields(k, { ...rec, body: await sealFields(k, rec, { a: 1 }) }), { a: 1 });
  assert.equal(typeof idbBackend, 'function');
});

// A small stand-in for IndexedDB (the parts idbBackend uses), so its path runs here too; the browser runs the real one.
function fakeIdb() {
  const dbs = new Map();
  const req = (fn) => { const r = { result: undefined, error: null }; queueMicrotask(() => { try { r.result = fn(); } catch (e) { r.error = e; } r.onsuccess?.(); }); return r; };
  return {
    open(name) {
      const r = { result: null, error: null };
      queueMicrotask(() => {
        let db = dbs.get(name);
        const fresh = !db;
        if (fresh) { db = { stores: new Map(), createObjectStore(n, o) { db.stores.set(n, { o, rows: new Map(), seq: 0 }); } }; dbs.set(name, db); }
        db.close = () => {};
        db.transaction = (n) => {
          const st = db.stores.get(n), t = {};
          t.objectStore = () => ({
            get: (k) => req(() => structuredClone(st.rows.get(k))),
            put: (v) => req(() => { st.rows.set(v[st.o.keyPath], structuredClone(v)); }),
            add: (v) => req(() => { st.rows.set(++st.seq, structuredClone(v)); }),
            getAll: () => req(() => [...st.rows.values()].map((x) => structuredClone(x))),
          });
          setTimeout(() => t.oncomplete?.(), 0);
          return t;
        };
        r.result = db;
        if (fresh) r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
}
test('the IndexedDB backend keeps records and the audit', async () => {
  const be = idbBackend('t', fakeIdb()), st = openStore({ backend: be, keys: await keys() });
  const c = await st.create('client', { name: 'Kept' }); await st.update(c.id, { name: 'Kept again' });
  assert.equal((await st.get(c.id)).name, 'Kept again'); assert.equal((await st.list('client')).length, 1);
  assert.equal((await st.audit()).length, 2); assert.equal(await be.get('missing'), null);
});
