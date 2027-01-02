// The Studio's record store (story 11.0 G3–G5, 11.4; spec studio-data): sealed records, versions, archive and undo, deleting
// and bringing back, finance sealed apart, older keys, and what waits to be sent. Its log: studio-audit.test.mjs. Made-up
// atelier data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey, scopeOf, sealJSON, openScoped, TYPES, SCOPES, idbBackend } from '../js/studio/store.js';
import { hlcClock } from '../js/studio/sync.js';
import { fakeIdb } from './helpers/idb.mjs';

const keys = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] });

test('a client is one sealed record, version 1; nothing readable in the clear', async () => {
  const k = await keys(), be = memoryBackend(), st = openStore({ backend: be, keys: k, user: 'Ana' });
  const c = await st.create('client', { name: 'Made-up Client', phone: '0917 000 0000' });
  const raw = await be.get(c.id);
  assert.equal(raw.v, 1); assert.equal(raw.scope, 'studio'); assert.ok(!JSON.stringify(raw).includes('Made-up'), 'fields sealed');
  assert.equal((await st.get(c.id)).name, 'Made-up Client');
  assert.ok(!JSON.stringify(await be.entries()).includes('Made-up'), 'nor in its log');
  await assert.rejects(st.create('client', { id: c.id, name: 'Another' }), /There is a record .* already/);
});
test('updates make new versions; a sealed body cannot be moved to another record', async () => {
  const k = await keys(), be = memoryBackend(), st = openStore({ backend: be, keys: k });
  const a = await st.create('client', { name: 'A', notes: 'x' }), b = await st.create('client', { name: 'B' });
  const a2 = await st.update(a.id, { notes: 'y' });
  assert.equal(a2.v, 2); assert.equal(a2.name, 'A'); assert.equal(a2.notes, 'y');
  const ra = await be.get(a.id), rb = await be.get(b.id);
  await be.write([[{ ...rb, body: ra.body }]]);
  await assert.rejects(st.get(b.id), 'bound to its own id');
  assert.deepEqual((await st.list('client')).map((c) => c.name), ['A'], 'the list goes on without it');
  assert.deepEqual([...st.unreadable], [b.id], 'and says which cannot be opened');
  await be.write([[rb]]); assert.equal((await st.list('client')).length, 2); assert.equal(st.unreadable.size, 0);
  await assert.rejects(st.update('nope', {}), /No record nope/);
  assert.equal((await st.update(a.id, { notes: 'y', phone: null })).v, 2, 'what is saved as it was makes no new version');
});
test('a change that comes before the record itself waits: nothing half there is listed, and nothing is lost', async () => {
  const st = openStore({ keys: await keys() }), set = (id, type, fields, hlc, more = {}) => ({ kind: 'set', id, type, fields, hlc, hlcs: Object.fromEntries(Object.keys(fields).map((k) => [k, hlc])), at: '2027-01-01T00:00:00.000Z', ...more });
  await st.applyRemote(set('o1', 'order', { stage: 'Fitting' }, '2027-01-02T00:00:00.000Z-0-tablet')); await st.applyRemote(set('q1', 'quotation', { status: 'sent' }, '2027-01-02T00:00:00.000Z-0-tablet')); await st.applyRemote({ kind: 'archive', id: 'p1', type: 'payment', hlc: '2027-01-02T00:00:00.000Z-0-tablet' });
  assert.deepEqual(Object.values(await st.lists(['order', 'quotation', 'payment'], { archived: true })).map((l) => l.length), [0, 0, 0]); assert.equal(st.unreadable.size, 0); assert.equal((await st.get('o1')).stage, 'Fitting', 'kept');
  await st.applyRemote(set('o1', 'order', { number: 'ORD-1', stage: 'Design approval', garment: 'Gown' }, '2027-01-01T00:00:00.000Z-0-phone'));
  assert.deepEqual((await st.list('order')).map((o) => [o.number, o.stage, o.garment]), [['ORD-1', 'Fitting', 'Gown']], 'the later change is still the one that counts');
});
test('put away: kept with its history, hidden from the list, Undo restores it', async () => {
  const st = openStore({ keys: await keys() });
  const m = await st.create('material', { name: 'Chiffon, made-up', unit: 'yd' });
  await st.archive(m.id);
  assert.deepEqual((await st.list('material')).length, 0); assert.equal((await st.list('material', { archived: true })).length, 1);
  await st.restore(m.id);
  assert.equal((await st.list('material'))[0].name, 'Chiffon, made-up');
  await assert.rejects(st.archive('x'), /No record/); await assert.rejects(st.restore('x'), /No record/);
});
test('finance is sealed apart: a role without the finance key cannot read or write it', async () => {
  const k = await keys(), be = memoryBackend(), owner = openStore({ backend: be, keys: k });
  const q = await owner.create('quotation', { total: '19001.25', client: 'c1' }); await owner.create('client', { name: 'C' });
  const seamstress = openStore({ backend: be, keys: { studio: k.studio } });
  assert.equal(await seamstress.get(q.id), null); assert.equal((await seamstress.list('quotation')).length, 0);
  assert.equal((await seamstress.list('client')).length, 1);
  await assert.rejects(seamstress.create('payment', { amount: '1' }), /cannot see payment/);
  assert.equal(await seamstress.applyRemote({ kind: 'set', id: 'p9', type: 'payment', fields: { amount: '1' }, hlc: 'x' }), null, 'no key: not applied');
  assert.equal(await seamstress.waiting(), 1, 'what waits is counted for what it can send'); assert.equal((await seamstress.pending()).length, 1);
  assert.equal(scopeOf('rate'), 'finance'); assert.throws(() => scopeOf('song'), /Not a Studio record type/);
  assert.ok(Object.values(TYPES).every((s) => SCOPES.includes(s)));
  assert.equal(await owner.get('missing'), null);
});
test('older keys open what they sealed; what is saved again is under the key in use', async () => {
  const before = await keys(), be = memoryBackend(), c = await openStore({ backend: be, keys: before }).create('client', { name: 'Made-up Client' });
  const now = { ...(await keys()), old: [{ studio: before.studio }] }, st = openStore({ backend: be, keys: now });
  assert.equal((await st.get(c.id)).name, 'Made-up Client');
  await st.update(c.id, { notes: 'silk' });
  assert.equal((await openStore({ backend: be, keys: { studio: now.studio } }).get(c.id)).notes, 'silk', 'without the older key');
  await assert.rejects(openStore({ backend: be, keys: before }).get(c.id), 'and not with it alone');
  await assert.rejects(openScoped({}, 'studio', 'x', await sealJSON(now.studio, 'x', 1)), /No key opens this/);
});
test('what waits is marked on the record itself: only the fields changed here go out, each with its clock', async () => {
  let t = 1000, heard = 0;
  const k = await keys(), st = openStore({ keys: k, device: 'phone', clock: hlcClock('phone', () => ++t), onWrite: () => { heard++; } });
  const c = await st.create('client', { name: 'Made-up Client', phone: '1' });
  assert.equal(heard, 1); assert.equal(await st.waiting(), 1);
  let [w] = await st.pending();
  assert.equal(w.scope, 'studio'); assert.deepEqual(w.change.fields, { name: 'Made-up Client', phone: '1' }); assert.deepEqual(Object.keys(w.change.hlcs), ['name', 'phone']);
  await st.sent([w.mark]); assert.equal(await st.waiting(), 0); assert.deepEqual(await st.pending(), []);
  await st.update(c.id, { phone: '2' });
  [w] = await st.pending(); assert.deepEqual(w.change.fields, { phone: '2' }, 'only what changed since');
  await st.update(c.id, { notes: 'meanwhile' }); await st.sent([w.mark]);
  assert.equal(await st.waiting(), 1, 'a change made while it was being sent still waits');
  [w] = await st.pending(); assert.deepEqual(w.change.fields, { notes: 'meanwhile' });
  await st.sent([w.mark]);
  // another device's change does not go out again; archiving does, with its own clock
  assert.equal(await st.applyRemote({ kind: 'set', id: c.id, type: 'client', fields: { notes: 'from the tablet' }, hlc: '000000009999999-000000-tablet' }), true);
  assert.equal(await st.waiting(), 0);
  await st.archive(c.id); [w] = await st.pending();
  assert.equal(w.change.archived, true); assert.deepEqual(w.change.fields, {}); await st.sent([w.mark]);
  // all of it again (a device that joins): every field with the clock it has, whoever wrote it
  await st.resendAll(); await st.resendAll();
  [w] = await st.pending(); assert.deepEqual(w.change.fields, { name: 'Made-up Client', phone: '2', notes: 'from the tablet' });
  assert.equal(w.change.hlcs.notes, '000000009999999-000000-tablet'); assert.equal(w.change.archived, true); await st.sent([w.mark]);
  const [all] = await st.pending({ everything: true });
  assert.deepEqual(all.change.fields, { name: 'Made-up Client', phone: '2' }, 'everything this device wrote, waiting or not; the tablet sends its own');
  assert.equal(await st.lastClock(), '000000009999999-000000-tablet');
});
test('another device\'s change is taken field by field, the later one wins, in any order and any number of times', async () => {
  const k = await keys(), st = openStore({ keys: k }), at = (n) => `00000000000000${n}-000000-ipad`;
  const c1 = { kind: 'set', id: 'c1', type: 'client', fields: { phone: '1', notes: 'a' }, hlc: at(1) }, c2 = { kind: 'set', id: 'c1', type: 'client', fields: { notes: 'b' }, hlc: at(3) };
  assert.equal(await st.applyRemote(c2), true); assert.equal(await st.applyRemote(c1), true); assert.equal(await st.applyRemote(c1), false, 'the same again changes nothing');
  const { phone, notes } = await st.get('c1'); assert.deepEqual([phone, notes], ['1', 'b']);
  assert.equal(await st.applyRemote({ kind: 'archive', id: 'c1', type: 'client', hlc: at(5) }), true);
  assert.equal(await st.applyRemote({ kind: 'restore', id: 'c1', type: 'client', hlc: at(4) }), false, 'the later archive wins over an older restore');
  assert.equal((await st.get('c1')).archived, true);
  assert.equal((await st.get('c1')).created, new Date(1).toISOString(), 'when it was made, wherever that was');
  await st.applyRemote({ kind: 'set', id: 'c3', type: 'client', fields: { name: 'x' }, hlc: 'odd clock' }); assert.ok((await st.get('c3')).created > '2020');
});
test('two saves at once: both are kept (each reads the record again when the other wrote it first)', async () => {
  const k = await keys(), be = memoryBackend(), a = openStore({ backend: be, keys: k }), b = openStore({ backend: be, keys: k });
  const c = await a.create('client', { name: 'Made-up Client' });
  await Promise.all([a.update(c.id, { phone: '1' }), b.update(c.id, { notes: '2' }), a.update(c.id, { email: '3' })]);
  const x = await a.get(c.id); assert.deepEqual([x.phone, x.notes, x.email, x.v], ['1', '2', '3', 4]);
  const [w] = await a.pending(); await Promise.all([a.sent([w.mark]), b.update(c.id, { phone: '4' })]);
  assert.equal((await a.get(c.id)).phone, '4'); assert.equal(await a.waiting(), 1);
});
test('a record from before 1.54 (no clock per field) keeps working: it changes, and goes out whole when asked', async () => {
  const k = await keys(), be = memoryBackend(), rec = { id: 'old', type: 'client', scope: 'studio', v: 3, hlc: '000000000005000-000000-phone', created: '2026-12-01T00:00:00.000Z', updated: '2026-12-02T00:00:00.000Z', archived: false };
  await be.write([[{ ...rec, body: await sealJSON(k.studio, 'client:old', { name: 'Made-up Client', phone: '1' }) }]]);
  const st = openStore({ backend: be, keys: k, device: 'phone', clock: hlcClock('phone', () => 6000) });
  assert.equal(await st.waiting(), 0); await st.update('old', { phone: '2' });
  const x = await st.get('old'); assert.deepEqual([x.name, x.phone, x.v], ['Made-up Client', '2', 4]);
  await st.resendAll(); const [w] = await st.pending();
  assert.equal(w.change.hlcs.name, rec.hlc); assert.equal(w.change.at, rec.created);
});
test('a record that cannot be opened is left where it is when the others are sent', async () => {
  const k = await keys(), be = memoryBackend(), other = await keys();
  await openStore({ backend: be, keys: other }).create('client', { name: 'sealed elsewhere' });
  const st = openStore({ backend: be, keys: k }); await st.create('client', { name: 'mine' });
  assert.equal((await st.pending()).length, 1); assert.equal(st.unreadable.size, 1); assert.equal((await st.sealed()).length, 2);
});

test('the IndexedDB backend keeps records, and writes only over the version it was given', async () => {
  const be = idbBackend('t', fakeIdb()), st = openStore({ backend: be, keys: await keys() });
  const c = await st.create('client', { name: 'Kept' }); await st.update(c.id, { name: 'Kept again' });
  assert.equal((await st.get(c.id)).name, 'Kept again'); assert.equal((await st.list('client')).length, 1);
  assert.equal(await be.get('missing'), null);
  const r = await be.get(c.id);
  assert.equal(await be.write([[{ ...r, v: 9 }, 1]]), false); assert.equal((await be.get(c.id)).v, 2);
  assert.equal(await be.write([[{ ...r, v: 9 }, 2]]), true); assert.equal((await be.get(c.id)).v, 9); assert.equal(await be.write([[{ ...r, v: 1 }]]), true); assert.equal(await be.write([]), true);
  assert.equal(await be.write([[{ ...r, id: 'new', v: 1 }, 0], [{ ...r, v: 2 }, 7]]), false); assert.equal(await be.get('new'), null, 'several records: all of them or none');
});
test('a full device, or another fault, is said, and nothing counts as saved', async () => {
  for (const [name, says] of [['QuotaExceededError', /^Error: This device is full, so this was not saved/], ['UnknownError', /made-up fault/]]) {
    const st = openStore({ backend: idbBackend('full', fakeIdb({ fails: Object.assign(new Error('made-up fault'), { name }) })), keys: await keys() });
    await assert.rejects(st.create('client', { name: 'A' }), says);
  }
});

test('several types in one reading; photos and receipts are never read with a list (story 11.2)', async () => {
  for (const backend of [memoryBackend(), idbBackend('large', fakeIdb())]) {
    const st = openStore({ backend, keys: await keys() }), reads = [], all = backend.all;
    backend.all = async (o) => { const out = await all(o); reads.push(out.map((r) => r.type).sort().join(' ')); return out; };
    const a = await st.create('client', { name: 'A', tags: ['x'] }), f = await st.create('file', { url: 'data:image/jpeg;base64,photo' }), d = await st.create('document', { name: 'receipt', url: 'data:application/pdf;base64,x' });
    await st.create('order', { id: 'order-1', number: 'ORD-1' }); await st.create('payment', { amount: '5' }); const gone = await st.create('client', { name: 'B' }); await st.archive(gone.id, { why: 'twice' });
    assert.match(f.id, /^file-/); assert.match(d.id, /^file-/);
    const l = await st.lists(['client', 'order', 'payment']);
    assert.deepEqual(Object.entries(l).map(([t, rs]) => [t, rs.length]), [['client', 1], ['order', 1], ['payment', 1]]); assert.equal(reads.at(-1), 'client client order payment', 'the photo and the receipt stayed where they are');
    assert.equal((await st.lists(['client'], { archived: true })).client[1].why, 'twice', 'why, written together with putting it away');
    assert.equal((await st.list('file')).length, 1); assert.equal(reads.at(-1), 'client client document file order payment'); assert.equal((await st.get(f.id)).url, 'data:image/jpeg;base64,photo'); assert.equal((await st.lists(['document'])).document[0].name, 'receipt');
    assert.deepEqual((await backend.large()).sort(), [f.id, d.id].sort(), 'their ids, without reading them'); assert.equal((await st.restore(gone.id, { why: null })).archived, false); assert.ok(a);
  }
});
test('a record that did not change is opened once; what a screen gets can not be changed for the others', async () => {
  const st = openStore({ backend: memoryBackend(), keys: await keys() }), c = await st.create('client', { name: 'A', list: [{ a: 1 }] }), real = crypto.subtle.decrypt;
  let opened = 0; crypto.subtle.decrypt = function decrypt(...x) { opened++; return real.apply(crypto.subtle, x); };
  try {
    const one = (await st.list('client'))[0]; await st.list('client'); const two = await st.get(c.id); assert.equal(opened, 1);
    one.name = 'mine only'; assert.equal(two.name, 'A'); assert.throws(() => { two.list[0].a = 2; }, TypeError);
    await st.update(c.id, { name: 'B' }); opened = 0; assert.equal((await st.get(c.id)).name, 'B'); assert.equal(opened, 1); await st.archive(c.id); assert.equal((await st.get(c.id)).archived, true);
  } finally { crypto.subtle.decrypt = real; }
});
test('save: made the first time, changed after that; nothing is lost when another device made it too', async () => {
  const st = openStore({ backend: memoryBackend(), keys: await keys() });
  assert.equal((await st.save('setting', 'setting-costing', { profit: '30' })).v, 1); assert.equal((await st.save('setting', 'setting-costing', { overhead: '12' })).v, 2);
  const s = await st.get('setting-costing'); assert.deepEqual([s.profit, s.overhead], ['30', '12']);
});
test('deleted: out of every list at once, sealed with who and why, and back as it was; what goes with it does too', async () => {
  for (const backend of [memoryBackend(), idbBackend('deleted', fakeIdb())]) {
    const st = openStore({ backend, keys: await keys(), user: 'u1', who: () => ({ name: 'Ana', role: 'owner' }) });
    const o = await st.create('order', { number: 'ORD-1', garment: 'Gown' }), p = await st.create('payment', { amount: '500', orderId: o.id }), v = await st.create('payment', { amount: '20', orderId: o.id }); await st.archive(v.id, { voided: { at: '2027-01-02', why: 'Typed twice' } });
    const gone = await st.remove([o.id, p.id, v.id], 'A test order');
    assert.deepEqual(gone.map((r) => [r.archived, r.deleted.by, r.deleted.name, r.deleted.why, r.deleted.was]), [[true, 'u1', 'Ana', 'A test order', false], [true, 'u1', 'Ana', 'A test order', false], [true, 'u1', 'Ana', 'A test order', true]]); assert.equal(new Set(gone.map((r) => r.deleted.group)).size, 1);
    assert.deepEqual(Object.values(await st.lists(['order', 'payment'], { archived: true })).map((l) => l.length), [0, 0]); assert.deepEqual(Object.values(await st.lists(['order', 'payment'], { archived: true, deleted: true })).map((l) => l.length), [1, 2]);
    assert.deepEqual(await st.remove([o.id]), [null], 'once'); await assert.rejects(st.remove(['nothing']), /No record nothing/);
    const back = await st.bringBack([o.id, p.id, v.id]); assert.deepEqual(back.map((r) => [r.archived, r.deleted]), [[false, null], [false, null], [true, null]], 'one that was voided before is void again'); assert.deepEqual(await st.bringBack([o.id]), [null]);
    assert.equal((await st.get(v.id)).voided.why, 'Typed twice');
  }
});
test('deleting between devices: an earlier version sees a record put away; one it brings back is there again, and stays when it is put away', async () => {
  const k = await keys(), here = openStore({ keys: k, device: 'a', clock: hlcClock('a', () => 1000) }), there = openStore({ keys: k, device: 'b', clock: hlcClock('b', () => 2000) }), send = async (from, to) => { for (const { change } of await from.pending()) await to.applyRemote(change); };
  const c = await here.create('client', { name: 'Made-up' }); await here.remove([c.id]); await send(here, there);
  assert.equal((await there.get(c.id)).archived, true); assert.equal((await there.list('client', { archived: true })).length, 0);
  // version 1.55 knows no deleting: its "Restore" changes only whether the record is put away
  await here.applyRemote({ kind: 'restore', id: c.id, type: 'client', hlc: '000000000003000-000000-old' }); assert.deepEqual((await here.list('client')).map((x) => x.name), ['Made-up']);
  await here.archive(c.id); assert.equal((await here.list('client', { archived: true })).length, 1, 'put away now, not deleted');
});
