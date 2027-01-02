// The Studio's audit log (story 11.4; spec studio-audit-log): an entry with every change, in one write with it; the chain of
// each device and what shows in it; the log between devices through a stand-in GitHub, with files deleted, changed and faked
// there; what was logged before 1.56.0; the records in words. Made-up business and clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, idbBackend, newScopeKey } from '../js/studio/store.js';
import { entriesAfter, openEntry, printOf, checked, compared, changesOf } from '../js/studio/audit.js';
import { logRound } from '../js/studio/logsync.js';
import { hlcClock, remote } from '../js/studio/sync.js';
import { memoryKv } from '../js/studio/link.js';
import { GROUPS, ACTION_NAMES, actionName, fieldName, kindName, kindOf, titleOf, reasonOf, valueText } from '../js/studio/words.js';
import { TYPES } from '../js/studio/store.js';
import { fakeIdb } from './helpers/idb.mjs';
import { fakeGitHub } from './helpers/github.mjs';
import { readable } from './helpers/plain.mjs';

const made = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] });
/** What a device's own entries say, in order. */
const logOf = async (st, d = 'this') => Promise.all((await st.backend.entries(d)).map((e) => st.readEntry(e)));

// ---------- an entry with every change ----------
test('each thing a person does is one entry: who, role, what, which record, before and after, why', async () => {
  for (const backend of [memoryBackend(), idbBackend('log', fakeIdb())]) {
    const st = openStore({ backend, keys: await made(), user: 'u1', who: () => ({ name: 'Ana', role: 'accounting' }) });
    const o = await st.create('order', { number: '2027-001', garment: 'Ivory gown', clientName: 'Mara' }), p = await st.create('payment', { amount: '5000', order: '2027-001', orderId: o.id, method: 'cash' });
    await st.update(p.id, { amount: '6000', notes: 'typed wrong' }); await st.archive(p.id, { voided: { at: '2027-01-02', why: 'Given back' } }); await st.restore(p.id, { voided: null }); await st.archive(o.id); await st.restore(o.id); await st.remove([o.id, p.id], 'A test'); await st.bringBack([o.id, p.id]); await st.note('export', { scope: 'finance', title: 'Payments as CSV' });
    const log = await logOf(st);
    assert.deepEqual(log.map((e) => [e.action, e.type]), [['create', 'order'], ['create', 'payment'], ['update', 'payment'], ['void', 'payment'], ['unvoid', 'payment'], ['archive', 'order'], ['restore', 'order'], ['delete', 'order'], ['delete', 'payment'], ['bringback', 'order'], ['bringback', 'payment'], ['export', undefined]]);
    assert.ok(log.every((e) => e.user === 'u1' && e.name === 'Ana' && e.role === 'accounting' && /^\d{4}-\d\d-\d\dT/.test(e.at)));
    assert.equal(log[0].title, 'Ivory gown, Mara'); assert.deepEqual(log[2].changes, [['amount', '5000', '6000'], ['notes', null, 'typed wrong']]); assert.equal(log[2].title, '₱6,000.00, order 2027-001');
    assert.equal(log[3].why, 'Given back'); assert.deepEqual([log[7].why, log[8].with, log[7].group === log[8].group], ['A test', o.id, true]); assert.equal(log[10].with, o.id); assert.deepEqual(log[3].changes, [], 'why it was voided is said once');
    assert.deepEqual((await backend.entries('this')).map((e) => [e.n, e.s]), [[1, 'studio'], ...Array.from({ length: 4 }, (_, i) => [i + 2, 'finance']), [6, 'studio'], [7, 'studio'], [8, 'studio'], [9, 'finance'], [10, 'studio'], [11, 'finance'], [12, 'finance']]);
    assert.deepEqual(await checked(await backend.entries('this')), { missing: 0, changed: [] }); assert.deepEqual((await backend.numbers()).length, 12); assert.equal((await backend.entries('this', 3, 5)).length, 3);
  }
});
test('the change and its entry are one write: a full device keeps neither; two at once leave no gap and lose nothing', async () => {
  const k = await made(), full = Object.assign(new Error('x'), { name: 'QuotaExceededError' }), idb = fakeIdb({ fails: full }), st = openStore({ backend: idbBackend('full', idb), keys: k });
  await assert.rejects(st.create('client', { name: 'A' }), /This device is full/); assert.deepEqual([...idb.dbs.get('full').stores.values()].map((s) => s.rows.size), [0, 0]);
  const be = idbBackend('two', fakeIdb()), a = openStore({ backend: be, keys: k }), b = openStore({ backend: be, keys: k });
  await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).create('client', { name: `C${i}` })).concat(a.note('open'), b.note('open')));
  const all = await be.entries('this'); assert.deepEqual(all.map((e) => e.n), Array.from({ length: 14 }, (_, i) => i + 1)); assert.deepEqual(await checked(all), { missing: 0, changed: [] }); assert.equal((await a.list('client')).length, 12);
});
test('what an entry holds of a change: parts of a field one by one, a picture only as a fact, a long text cut', () => {
  assert.deepEqual(changesOf({ values: { bust: '35', hip: '38' }, a: 1 }, { values: { bust: '35.5', hip: '38', waist: '28' }, a: 1 }), [['values.bust', '35', '35.5'], ['values.waist', null, '28']]);
  assert.deepEqual(changesOf({}, { thumb: 'data:image/jpeg;base64,xxxx', photo: { url: 'data:x', w: 2 }, list: [{ url: 'data:x' }], on: false, n: 0, empty: '' }), [['thumb', null, '(a picture)'], ['photo.url', null, '(a picture)'], ['photo.w', null, 2], ['list', null, [{ url: '(a picture)' }]], ['on', null, false], ['n', null, 0], ['empty', null, null]]);
  const [[, , cut]] = changesOf({}, { notes: 'x'.repeat(900) }); assert.equal(cut.length, 301); assert.match(changesOf({}, { lines: Array.from({ length: 90 }, (_, i) => ({ i })) })[0][2], /^\[\{"i":0\}.*…$/);
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, i])); assert.equal(changesOf({}, { many }).length, 1, 'too many parts are one'); assert.deepEqual(changesOf({ x: { a: 1 } }, { x: 'word' }), [['x', { a: 1 }, 'word']]); assert.deepEqual(changesOf({ deleted: null, voided: null, a: 1 }, { deleted: { at: 'x' }, voided: { at: 'y' }, a: 1 }), []);
});
test('the actions from before 1.56.0 are taken over once, without details; what came from other devices is in their own logs', async () => {
  const before = [...Array.from({ length: 250 }, (_, i) => ({ at: `2026-12-25T00:00:${String(i % 60).padStart(2, '0')}.000Z`, user: 'u1', device: 'this', action: 'update', type: 'client', id: `c${i}`, v: 2 })), { at: '2026-12-26T00:00:00.000Z', user: 'sync', action: 'sync', type: 'client', id: 'c1' }, { at: '2026-12-26T00:00:00.000Z', user: 'u1', action: 'create', type: 'payment', id: 'p1' }, { at: 'x', user: 'u1', action: 'create', type: 'song', id: 's1' }];
  const k = await made(), st = openStore({ backend: memoryBackend({ before }), keys: k }); await st.takeOver(); await st.takeOver();
  const log = await logOf(st); assert.deepEqual(log.map((e) => [e.action, e.old.length]), [['before', 200], ['before', 50], ['before', 1]]); assert.deepEqual(log[2].old, [['2026-12-26T00:00:00.000Z', 'u1', 'create', 'payment', 'p1']]);
  const none = openStore({ keys: k }); await none.takeOver(); assert.equal(await none.backend.last('this'), null);
  const idb = fakeIdb(), be = idbBackend('old', idb); await be.get('x'); const rows = idb.dbs.get('old').stores.get('audit').rows; rows.set(1, { ...before[0] }); rows.set(2, before[251]);
  const real = openStore({ backend: be, keys: k }); await real.create('client', { name: 'A' }); assert.equal((await be.before()).length, 2); assert.equal((await be.entries()).length, 1, 'what was logged before lies beside the chain'); await real.takeOver(); assert.equal((await be.entries()).length, 1, 'not in the middle of it');
});

// ---------- the chain ----------
test('a missing or a changed entry shows; an entry cannot be put under another number, device or fingerprint', async () => {
  const k = await made(), all = await entriesAfter(null, 'a', k, [1, 2, 3, 4, 5].map((x) => ({ s: 'studio', body: { x } })));
  assert.deepEqual(await checked(all), { missing: 0, changed: [] }); assert.deepEqual(await checked([all[0], all[2], all[4]]), { missing: 2, changed: [] }); assert.deepEqual(await checked(all.slice(2)), { missing: 2, changed: [] });
  const [other] = await entriesAfter(all[1], 'a', k, [{ s: 'studio', body: { x: 99 } }]); assert.deepEqual(await checked(all.with(2, other)), { missing: 0, changed: [3] });
  assert.deepEqual(await openEntry(k, all[3]), { x: 4 }); for (const bad of [{ n: 5 }, { d: 'b' }, { p: await printOf(all[0]) }]) await assert.rejects(openEntry(k, { ...all[3], ...bad }));
});
test('of two entries under one number the true one is kept: what opens before what does not, then the one the next entry names', async () => {
  const k = await made(), strange = await made(), opens = (e) => openEntry(k, e).then(() => true, () => false), cannot = async () => null, of = (l) => new Map(l.map((e) => [e.n, e]));
  const all = await entriesAfter(null, 'a', k, [1, 2, 3].map((x) => ({ s: 'studio', body: { x } }))), [late] = await entriesAfter(all[0], 'a', k, [{ s: 'studio', body: { x: 'rewritten' } }]), fake = { ...(await entriesAfter(all[0], 'a', strange, [{ s: 'studio', body: { x: 'fake' } }]))[0] };
  assert.deepEqual(await compared(of(all), all, opens), { take: [], wrong: [], open: [] }); assert.deepEqual(await compared(of([]), all, opens), { take: all, wrong: [], open: [] });
  assert.deepEqual(await compared(of([]), [fake], opens), { take: [], wrong: [], open: [2] }, 'one that nobody here sealed is not taken'); assert.deepEqual(await compared(of([]), [fake], cannot), { take: [fake], wrong: [], open: [] }, 'without the key one cannot tell');
  assert.deepEqual(await compared(of(all), [fake], opens), { take: [], wrong: [2], open: [] }); assert.deepEqual(await compared(of([all[0], fake]), [all[1]], opens), { take: [all[1]], wrong: [], open: [] });
  assert.deepEqual(await compared(of(all), [late], opens), { take: [], wrong: [2], open: [] }, 'the next entry names mine'); assert.deepEqual(await compared(of([late]), all.slice(1), opens), { take: [all[1], all[2]], wrong: [], open: [] }, 'the next one there names theirs');
  assert.deepEqual(await compared(of([all[1]]), [late], opens), { take: [], wrong: [], open: [2] }, 'the last one: not decided yet'); assert.deepEqual(await compared(of([all[1]]), [late], cannot), { take: [], wrong: [], open: [2] });
});

// ---------- between devices ----------
const repo = { owner: 'me', repo: 'app' };
/** A device of a Studio with the keys `k` ({ studio, finance? }), as session.js runs the log's round. */
function phone(name, gh, k, { box = memoryKv(), backend = memoryBackend() } = {}) {
  const d = { name, box, backend, keys: k, rem: () => remote({ token: 't', repo, fetchFn: gh.fetch }), user: `${name} person` };
  d.open = () => { d.store = openStore({ backend, keys: d.keys, user: d.user, device: name, clock: hlcClock(name) }); };
  d.round = (o = {}) => logRound({ rem: d.rem(), box, store: d.store, keys: d.keys, device: name, ...o });
  d.says = async (of) => (await logOf(d.store, of)).map((e) => (e ? `${e.action} ${e.title ?? ''}`.trim() : 'sealed'));
  d.open();
  return d;
}
async function studio() { const gh = fakeGitHub(), k = await made(); await remote({ token: 't', repo, fetchFn: gh.fetch }).ensureBranch(); return { gh, k, own: phone('own', gh, k), acc: phone('acc', gh, k), sew: phone('sew', gh, { studio: k.studio, old: [] }) }; }
const logPaths = (gh) => gh.paths().filter((p) => p.startsWith('audit/'));

test('every device has the whole log; a role without money keeps what is about money sealed; nothing readable on GitHub', async () => {
  const { gh, own, sew } = await studio();
  await own.store.create('client', { name: 'Made-up Mara' }); await own.store.create('payment', { amount: '5000', order: 'ORD-1' }); assert.deepEqual(await own.round(), { sent: 2, taken: 0, mended: 0 }); assert.deepEqual(logPaths(gh), ['audit/own/00000001-00000002.json']);
  assert.deepEqual(await sew.round(), { sent: 0, taken: 2, mended: 0 }); assert.deepEqual(await sew.says('own'), ['create Made-up Mara', 'sealed']); assert.equal((await sew.backend.entries('own')).length, 2);
  await sew.store.create('fitting', { date: '2027-01-03', order: 'ORD-1' }); await sew.round(); assert.deepEqual(await own.round(), { sent: 0, taken: 1, mended: 0 }); assert.deepEqual(await own.says('sew'), ['create 2027-01-03, order ORD-1']);
  assert.deepEqual(readable(gh.everything(), 'Mara', 'Made-up', '5000', 'person', 'create'), []); const n = gh.log.length; await own.round(); await own.round(); assert.ok(gh.log.length - n <= 6, 'with nothing new it only asks'); const m = gh.log.length; await own.round(); assert.deepEqual(gh.log.slice(m), ['GET /git/ref/heads/studio-data']);
});
test('files deleted on GitHub are put back: its own by each device, all of them by one whose role reads the whole log', async () => {
  const { gh, k, own, acc, sew } = await studio(), more = phone('new', gh, k);
  for (const d of [own, acc, sew]) { await d.store.create('client', { name: `From ${d.name}` }); await d.store.create('client', { name: `Again ${d.name}` }); await d.round(); } for (const d of [own, acc, sew]) await d.round();
  const all = logPaths(gh), wipe = () => { gh.refs.delete('studio-data'); return own.rem().ensureBranch(); };
  await wipe(); assert.deepEqual(await sew.round(), { sent: 0, taken: 0, mended: 2 }); assert.deepEqual(logPaths(gh), ['audit/sew/00000001-00000002.json']); assert.deepEqual(await acc.round(), { sent: 0, taken: 0, mended: 4 }); assert.deepEqual(logPaths(gh), all); assert.deepEqual(await own.round(), { sent: 0, taken: 0, mended: 0 });
  assert.equal((await more.round()).taken, 6); assert.deepEqual(await more.says('sew'), ['create From sew', 'create Again sew']); assert.deepEqual(await checked(await more.backend.entries('own')), { missing: 0, changed: [] });
});
test('an entry changed on GitHub, or a part taken out of a file, is put right; a fake one is not believed', async () => {
  const { gh, k, own, acc, sew } = await studio(), path = 'audit/sew/00000001-00000003.json'; for (const n of ['a', 'b', 'c']) await sew.store.create('client', { name: n }); await sew.round(); await own.round(); await acc.round();
  const right = gh.text(path), file = JSON.parse(right), spoil = (fn) => { const f = structuredClone(file); fn(f.entries); gh.write(path, JSON.stringify(f)); };
  spoil((e) => { e[1].ct = e[0].ct; }); assert.deepEqual(await own.round(), { sent: 0, taken: 0, mended: 3 }); assert.equal(gh.text(path), right); assert.deepEqual(await own.says('sew'), ['create a', 'create b', 'create c']);
  spoil((e) => { e.splice(1, 1); }); assert.equal((await sew.round()).mended, 3, 'the device itself'); assert.equal(gh.text(path), right); gh.write(path, 'no JSON'); assert.equal((await acc.round()).mended, 3); assert.equal(gh.text(path), right);
  const strange = await entriesAfter(null, 'sew', await made(), [1, 2, 3, 4].map((x) => ({ s: 'studio', body: { action: 'create', title: `fake ${x}` } }))), put = (d, from, to, entries) => gh.write(`audit/${d}/${String(from).padStart(8, '0')}-${String(to).padStart(8, '0')}.json`, JSON.stringify({ entries }));
  put('sew', 4, 4, [strange[3]]); put('ghost', 1, 2, [{ ...strange[0], d: 'ghost' }, { n: 2 }]); await own.round(); await acc.round(); assert.deepEqual([await own.says('sew'), await own.says('ghost')], [['create a', 'create b', 'create c'], []]);
  await sew.store.create('client', { name: 'd' }); await sew.round(); await sew.round(); const fresh = phone('fresh', gh, k); await fresh.round(); assert.deepEqual(await fresh.says('sew'), ['create a', 'create b', 'create c', 'create d'], 'what it really did is there beside the fake');
  // another device of the Studio wrote the end of a log anew, with the right key: each keeps what it saw first, and they do not go on for ever
  const [first] = JSON.parse(right).entries.map((e) => ({ d: 'sew', ...e })), anew = await entriesAfter(first, 'sew', k, [2, 3].map((x) => ({ s: 'studio', body: { action: 'create', title: `rewritten ${x}` } }))), late = phone('late', gh, k);
  spoil((e) => { e.splice(1, 2, ...anew); }); await late.round(); assert.deepEqual((await late.says('sew')).slice(0, 3), ['create a', 'create rewritten 2', 'create rewritten 3']); let n = 0; for (let i = 0; i < 9; i++) for (const d of [own, late]) n += (await d.round()).mended; assert.ok(n <= 6 * 3, `${n}`); assert.deepEqual((await own.says('sew')).slice(0, 3), ['create a', 'create b', 'create c']);
});
test('what a phone logged on its own before it joined is readable for the others; for a role without money it has no figures', async () => {
  const { gh, k, own } = await studio(), alone = await made(), tab = phone('tab', gh, alone); await tab.store.create('client', { name: 'Kept before' }); await tab.store.create('payment', { amount: '700', order: 'X' }); await tab.store.create('client', { name: 'And after' });
  tab.keys = { studio: k.studio, finance: k.finance, old: [{ ...alone, own: true }] }; tab.open(); assert.deepEqual(await tab.round(), { sent: 3, taken: 0, mended: 0 }); await own.round(); assert.deepEqual(await own.says('tab'), ['create Kept before', 'create ₱700.00, order X', 'create And after']); assert.deepEqual(await checked(await own.backend.entries('tab')), { missing: 0, changed: [] });
  const sews = phone('sews', gh, alone); await sews.store.create('payment', { amount: '800', order: 'Y' }); await sews.store.note('open'); sews.keys = { studio: k.studio, old: [{ ...alone, own: true }] }; sews.open(); await sews.round(); await own.round(); assert.deepEqual(await own.says('sews'), ['create', 'open']); assert.deepEqual((await logOf(own.store, 'sews'))[0].changes, []);
  // recorded with money, and the role lost money before it was sent: the entry is the Studio's, for those who have its key
  const was = phone('was', gh, { studio: k.studio, finance: k.finance, old: [] }); await was.store.create('payment', { amount: '900', order: 'Z' }); was.keys = { studio: k.studio, old: [] }; was.open(); await was.store.note('open'); assert.equal((await was.round()).sent, 2); await own.round(); assert.deepEqual(await own.says('was'), ['create ₱900.00, order Z', 'open']);
  gh.write('audit/was/00000001-00000002.json', '{}'); assert.equal((await was.round()).mended, 2, 'its own, also what it cannot open itself');
  assert.deepEqual(await openStore({ keys: { studio: k.studio } }).note('export', { scope: 'finance' }), undefined, 'a role without money logs nothing about it');
});
test('a phone whose storage was cleared goes on with its own numbers; the Studio of before is not mixed into a new one', async () => {
  const { gh, k, own } = await studio(); for (const n of ['1', '2', '3']) await own.store.create('client', { name: n }); await own.round();
  const again = phone('own', gh, k); await again.store.note('open'); await again.store.create('client', { name: '5' }); assert.deepEqual(await again.round(), { sent: 2, taken: 3, mended: 0 }); assert.deepEqual(await again.says('own'), ['create 1', 'create 2', 'create 3', 'open', 'create 5']); assert.deepEqual(await checked(await again.backend.entries('own')), { missing: 0, changed: [] }); assert.equal(logPaths(gh).length, 2);
  const blank = phone('own', gh, k); assert.deepEqual(await blank.round(), { sent: 0, taken: 5, mended: 0 }); await blank.store.create('client', { name: '6' }); await blank.round(); assert.equal((await blank.backend.last('own')).n, 6);
  // its owner started the Studio again, with other keys: this phone's own log goes there, the other devices' of before stay here
  const other = fakeGitHub(), k2 = await made(), b = phone('own', other, { ...k2, old: [{ ...k, own: true }] }, { backend: blank.backend }); await b.rem().ensureBranch(); await b.backend.keep(await entriesAfter(null, 'gone', k, [{ s: 'studio', body: { action: 'open' } }])); assert.deepEqual(await b.round(), { sent: 6, taken: 0, mended: 0 }); assert.deepEqual(logPaths(other).map((p) => p.split('/')[1]), ['own']);
});
test('a reply lost on the way, a busy branch, no connection: nothing twice and nothing lost', async () => {
  const { gh, own, acc } = await studio(); await own.store.create('client', { name: '1' });
  gh.lost = (m) => m === 'PUT'; await assert.rejects(own.round(), /needs the internet/); gh.lost = null; await own.store.create('client', { name: '2' }); assert.deepEqual(await own.round(), { sent: 1, taken: 0, mended: 0 }); assert.deepEqual(logPaths(gh), ['audit/own/00000001-00000001.json', 'audit/own/00000002-00000002.json']);
  await own.store.create('client', { name: '3' }); gh.before = (m) => (m === 'PUT' ? 409 : null); assert.deepEqual(await own.round(), { sent: 0, taken: 0, mended: 0 }); gh.before = (m) => (m === 'PUT' ? 500 : null); await assert.rejects(own.round(), /sending the log failed \(GitHub 500\)/); gh.before = null; assert.equal((await own.round()).sent, 1);
  await acc.round(); assert.deepEqual(await acc.says('own'), ['create 1', 'create 2', 'create 3']);
});
test('many small files of a device become one; large ones are split; the others notice nothing missing', async () => {
  const { gh, own, acc } = await studio(); for (let i = 0; i < 5; i++) { await own.store.create('client', { name: `c${i}` }); await own.round({ tidyAt: 99 }); } await acc.round(); assert.equal(logPaths(gh).length, 5);
  await own.store.note('open'); gh.before = (m, p) => (p === '/git/trees' ? 409 : null); await own.round({ tidyAt: 6 }); assert.equal(logPaths(gh).length, 6); gh.before = (m, p) => (p === '/git/trees' ? 500 : null); await own.store.note('open'); await assert.rejects(own.round({ tidyAt: 6 }), /GitHub 500/); gh.before = null;
  await own.store.note('open'); await own.round({ tidyAt: 6 }); assert.deepEqual(logPaths(gh), ['audit/own/00000001-00000008.json']); assert.deepEqual(await acc.round(), { sent: 0, taken: 3, mended: 0 }); assert.deepEqual(await own.round(), { sent: 0, taken: 0, mended: 0 }); assert.deepEqual(await acc.round(), { sent: 0, taken: 0, mended: 0 });
  const big = 'x'.repeat(280); for (let i = 0; i < 4; i++) await own.store.note('open', { changes: Array.from({ length: 1200 }, (_, j) => [`f${j}`, big, null]) }); await own.round(); const sizes = logPaths(gh).slice(1).map((p) => gh.text(p).length); assert.equal(sizes.length, 2); assert.ok(sizes.every((s) => s < 2100000), `${sizes}`);
});

// ---------- in words ----------
test('the records in words: kinds, names, fields and values as the screens say them', () => {
  assert.ok(Object.keys(TYPES).every((t) => kindName(t) !== 'Record')); assert.deepEqual([kindName('stock', 'purchase'), kindName('stock'), kindName('payable', 'pay'), kindName('setting', 'method'), kindName('song')], ['Purchase', 'Stock move', 'Bill payment', 'Payment method', 'Record']);
  assert.deepEqual([kindOf('stock', { kind: 'purchase' }), kindOf('stock', { kind: 'odd' }), kindOf('client', { kind: 'x' })], ['purchase', undefined, undefined]); const grouped = GROUPS.flatMap(([, , t]) => t); assert.deepEqual([...grouped].sort(), Object.keys(TYPES).sort());
  assert.equal(titleOf('payment', { amount: '9657/2', order: '7' }), '₱4,828.50, order 7'); assert.equal(titleOf('payment', { amount: 'odd' }), ''); assert.equal(titleOf('expense', { amount: '240', category: 'rent', memo: 'Workroom' }), '₱240.00, Rent, Workroom'); assert.equal(titleOf('client', { name: 'Mara' }), 'Mara'); assert.equal(titleOf('measurement', { date: '2027-01-01' }), '2027-01-01');
  assert.deepEqual([['quotation', { number: 'TDR-1', clientName: 'Mara' }], ['version', { number: 'TDR-1-R1' }], ['config', {}], ['file', {}], ['document', {}], ['batch', { lot: 'L1' }], ['payable', { owed: '800', supplier: 'Dye Works', ref: 'D-77' }], ['payable', { amount: '300' }], ['journal', { memo: 'Put in' }], ['material', { name: 'Satin', colour: 'Ivory' }], ['stock', { total: '500', at: '2027-01-01' }], ['costing', { kind: 'sheet', name: 'Gown' }], ['costing', { kind: 'labor', order: '7', date: '2027-01-01' }], ['fitting', { date: '2027-01-01', order: '7' }], ['qc', { date: '2027-01-01' }], ['post', { text: 'x'.repeat(200) }]].map(([t, f]) => titleOf(t, f).length), [11, 8, 0, 0, 0, 2, 24, 7, 6, 12, 19, 4, 19, 19, 10, 140]);
  assert.deepEqual(['phone', 'values.bust', 'values.custom:Bicep', 'garment.silhouette', 'deliveredAt', 'p:file-1', 'someNewThing'].map(fieldName), ['Phone', 'Bust', 'Bicep', 'Silhouette', 'Delivered on', 'Photo', 'Some new thing']);
  const says = (type, key, v, o) => valueText(type, key, v, o), id = '3f2b8a50-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
  assert.deepEqual([says('payment', 'amount', '9657/2'), says('costing', 'material', '1000/3'), says('stock', 'qty', '1/2'), says('rate', 'rate', '250'), says('order', 'due', '2027-01-04', { dayOf: () => 'Mon 4 Jan' }), says('client', 'notes', null), says('qc', 'passed', true), says('qc', 'passed', false), says('config', 'n', 3)], ['₱4,828.50', '₱333.33', '0.5', '₱250.00', 'Mon 4 Jan', '—', 'yes', 'no', '3']);
  assert.deepEqual([says('order', 'design', id, { nameOf: () => 'Ivory column gown' }), says('order', 'design', id), says('order', 'assigned', ['Ana', 'Bea']), says('order', 'assigned', []), says('journal', 'lines', [{ account: 1000, debit: '60000' }, { account: 3000, credit: '60000' }]), says('journal', 'lines', [{ account: 1 }]), says('costing', 'lines', [{ material: 'satin', qty: '3', whole: null }]), says('order', 'x', { a: 1, clientName: 'M' })], ['Ivory column gown', 'another record', 'Ana, Bea', '—', 'Cash on hand, ₱60,000.00 debit; Owner\'s equity, ₱60,000.00 credit', '1', '1 line: satin 3', 'A: 1, Client: M']);
  assert.deepEqual([says('expense', 'category', 'rent'), says('material', 'category', 'rent'), says('payment', 'method', 'bank'), says('expense', 'method', 'owner'), says('stock', 'method', 'account'), says('payment', 'method', 'setting-1', { nameOf: () => 'PayPal' }), says('recurring', 'every', 'month'), says('reconcile', 'account', 1020)], ['Rent', 'rent', 'Bank transfer', 'The owner\'s own money', 'On account', 'PayPal', 'Every month', 'GCash'], 'what is kept in short, in the words of the screens');
  assert.deepEqual([reasonOf({}), reasonOf({ why: 'twice' }), reasonOf({ closed: 'late receipt' }), reasonOf({ why: 'twice', closed: 'late receipt' })], ['', 'twice', 'the books were closed: late receipt', 'twice; the books were closed: late receipt']);
  assert.deepEqual([actionName('delete'), actionName('odd')], ['Deleted', 'odd']); assert.ok(ACTION_NAMES.length > 15 && ACTION_NAMES.every(([, t]) => t));
});
