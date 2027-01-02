// One list of clients (story 11.0 §1C, §2B): the Dressmaker's profiles and the Studio's clients, kept the same on one device
// and between devices, whichever side a name or a measurement was changed on. Made-up clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, newScopeKey } from '../js/studio/store.js';
import { hlcClock } from '../js/studio/sync.js';
import { toJSON, R } from '../js/studio/money.js';
import { memoryKv } from '../js/studio/link.js';
import { DRAFT_KEYS, currentOf, linkUp, linkProfiles, profileOf } from '../js/studio/people.js';

const DEFAULTS = { bust: 34, waist: 26, hip: 36, height: 66 };
/** A device: its Dressmaker (profiles, as js/app.js keeps them) and its Studio store. */
function device(name, keys, { room = 99 } = {}) {
  const d = { profiles: [], links: {}, n: 0, store: openStore({ keys, device: name, user: name, clock: hlcClock(name) }) };
  const unique = (want, self) => { let t = want, i = 2; while (d.profiles.some((p) => p !== self && p.name === t)) t = `${want} (${i++})`; return t; };
  d.add = (n, m = {}) => { const p = { id: `${name}-${++d.n}`, name: n, m: { ...DEFAULTS, ...m } }; d.profiles.push(p); return p; };
  d.app = {
    add: (n, m) => { if (d.profiles.length >= room) return null; const p = d.add(unique(n), m); return { id: p.id, name: p.name }; },
    change: (id, { name: to, m }) => { const p = d.profiles.find((x) => x.id === id); if (to) p.name = unique(to, p); if (m) p.m = { ...p.m, ...m }; return { id, name: p.name }; },
  };
  d.link = async () => { d.links = await linkUp({ store: d.store, links: d.links, profiles: d.profiles.map((p) => ({ ...p, m: { ...p.m } })), app: d.app, defaults: DEFAULTS, sample: (p) => p.name === 'Class sample' && DRAFT_KEYS.every((k) => p.m[k] === DEFAULTS[k]) }); return d.links; };
  d.clients = async () => (await d.store.list('client')).map((c) => c.name).sort();
  d.sets = async (client) => (await d.store.list('measurement')).filter((s) => s.client === client);
  d.measure = (client, values, date = '2099-01-01', unit = 'in') => d.store.create('measurement', { client, date, unit, values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, toJSON(R(String(v)))])) });
  return d;
}
const keysOf = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] });
/** What one device wrote goes to the other, as the sync does. */
async function meet(a, b) {
  for (const [from, to] of [[a, b], [b, a]]) { const w = await from.store.pending(); for (const { change } of w) if (change) await to.store.applyRemote(change); await from.store.sent(w.map((x) => x.mark)); }
}

test('a profile becomes a client with its measurements; a client added in the Studio gets a profile; once, however often it runs', async () => {
  const d = device('phone', await keysOf()); d.add('Ana', { bust: 38 }); d.add('Not measured');
  const bea = await d.store.create('client', { name: 'Bea' }); await d.measure(bea.id, { bust: 40, waist: 32 });
  for (let i = 0; i < 3; i++) await d.link();
  assert.deepEqual(await d.clients(), ['Ana', 'Bea', 'Not measured']);
  const ana = (await d.store.list('client')).find((c) => c.name === 'Ana'), [set, ...more] = await d.sets(ana.id);
  assert.equal(more.length, 0); assert.equal(set.from, 'dressmaker'); assert.deepEqual(currentOf([set]), { bust: 38, waist: 26, hip: 36 });
  assert.equal((await d.store.list('measurement')).length, 2, 'the profile still at the starting measurements has none of its own');
  const p = d.profiles.find((x) => x.name === 'Bea'); assert.deepEqual([p.m.bust, p.m.waist, p.m.hip], [40, 32, 36]);
});
test('a measurement or a name changed on either side reaches the other, one by one, the earlier sets kept', async () => {
  const d = device('phone', await keysOf()), p = d.add('Ana', { bust: 38 }); await d.link(); const c = (await d.store.list('client'))[0];
  p.m.waist = 30; p.name = 'Ana M.'; await d.link();
  assert.equal((await d.store.get(c.id)).name, 'Ana M.'); let sets = await d.sets(c.id); assert.equal(sets.length, 2); assert.deepEqual(currentOf(sets), { bust: 38, waist: 30, hip: 36 });
  await d.measure(c.id, { hip: 101.6 }, '2099-01-01', 'cm'); await d.store.update(c.id, { name: 'Ana Marie' }); await d.link();
  assert.equal(p.m.hip, 40, 'centimetres, exact'); assert.equal(p.name, 'Ana Marie'); assert.equal((await d.sets(c.id)).length, 3);
  // both sides at once: the profile's own change wins, the Studio's other ones stay
  await d.measure(c.id, { bust: 41, waist: 33 }, '2099-01-02'); p.m.bust = 39; await d.link(); sets = await d.sets(c.id);
  assert.deepEqual(currentOf(sets), { bust: 39, waist: 33, hip: 40 }); assert.deepEqual([p.m.bust, p.m.waist, p.m.hip], [39, 33, 40]); const n = sets.length; await d.link(); assert.equal((await d.sets(c.id)).length, n);
  // a name another profile already has here keeps its number here, and does not go back
  d.add('Cory', { bust: 50 }); await d.link(); await d.store.update(c.id, { name: 'Cory' }); await d.link(); await d.link(); assert.equal(p.name, 'Cory (2)'); assert.equal((await d.store.get(c.id)).name, 'Cory');
});
test('no starting values and no example known: every profile is a client with what it has', async () => {
  const d = device('phone', await keysOf()); d.add('Class sample', { bust: 40 });
  await linkUp({ store: d.store, profiles: d.profiles, app: d.app });
  assert.deepEqual(await d.clients(), ['Class sample']);
  assert.deepEqual(currentOf(await d.store.list('measurement')), { bust: 40, waist: 26, hip: 36 });
});
test('a measurement that is out of range, or a set without one, changes nothing', () => {
  const set = (date, values, unit = 'in') => ({ date, created: date, unit, values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, toJSON(R(String(v)))])) });
  assert.deepEqual(currentOf([set('2026-02-01', { bust: 36 }), set('2026-01-01', { bust: 34, waist: 28 }), set('2026-03-01', { bust: 0, hip: 9999 })]), { bust: 36, waist: 28 }); assert.deepEqual(currentOf([]), {});
});
test('the app\'s example is no client; before 1.54 it became one: put away, unless something was recorded for it', async () => {
  const keys = await keysOf(), d = device('phone', keys), s = d.add('Class sample'); await d.link(); assert.deepEqual(await d.clients(), []);
  for (const used of [false, true]) {
    const c = await d.store.create('client', { name: 'Class sample', profile: s.id }); if (used) await d.store.create('order', { number: 'ORD-1', client: c.id });
    await d.link(); assert.equal((await d.store.get(c.id)).archived, !used);
    if (!used) { assert.deepEqual(d.links, {}); await d.store.update(c.id, { profile: null }); }
  }
  s.m.bust = 40; await d.link(); assert.equal((await d.clients()).length, 1, 'measured: a client like any other');
});
test('a profile deleted here is not made again and its client stays; an archived client gets none, and restored it goes on', async () => {
  const d = device('phone', await keysOf()); d.add('Ana', { bust: 38 }); await d.link();
  const kept = d.profiles; d.profiles = []; await d.link(); assert.deepEqual([d.profiles.length, await d.clients()], [0, ['Ana']]); d.profiles = kept; await d.link(); assert.equal((await d.clients()).length, 1);
  const c = (await d.store.list('client'))[0]; await d.store.archive(c.id); d.profiles[0].m.bust = 39; await d.link(); assert.equal((await d.sets(c.id)).length, 1, 'at rest'); assert.equal(d.profiles.length, 1);
  await d.store.restore(c.id); await d.link(); assert.equal(currentOf(await d.sets(c.id)).bust, 39);
  const gone = await d.store.create('client', { name: 'Archived early' }); await d.store.archive(gone.id); await d.link(); assert.equal(d.profiles.length, 1);
  const full = device('pad', await keysOf(), { room: 0 }); await full.store.create('client', { name: 'No room' }); assert.deepEqual(await full.link(), {});
});
test('two devices: the same client added on both is one when the measurements agree, two when they do not', async () => {
  const keys = await keysOf(), a = device('phone', keys), b = device('tablet', keys);
  a.add('Ana', { bust: 38 }); await a.link(); await meet(a, b); b.add('ana ', { bust: 38 }); b.add('Bea', { bust: 40 }); await b.link(); await meet(a, b); await a.link(); await b.link(); await meet(a, b);
  assert.deepEqual((await a.clients()).length, 2); assert.deepEqual(a.profiles.map((p) => p.name), ['Ana', 'Bea']); assert.equal(b.profiles.length, 2);
  // changed on the tablet: the phone's profile follows, and nothing goes round in circles
  b.profiles[0].m.waist = 31; await b.link(); await meet(a, b); await a.link(); assert.equal(a.profiles[0].m.waist, 31);
  const sets = (await a.store.list('measurement')).length; for (let i = 0; i < 3; i++) { await a.link(); await meet(a, b); await b.link(); await meet(a, b); } assert.equal((await b.store.list('measurement')).length, sets);
  const c = device('pc', keys); c.add('Ana', { bust: 44 }); await meet(a, c); await c.link(); assert.equal((await c.clients()).length, 1, 'the older records are not here yet');
  for (const d of [a, b]) for (const { change } of await d.store.pending({ everything: true })) if (change) await c.store.applyRemote(change); await c.link();
  assert.equal((await c.clients()).filter((n) => n === 'Ana').length, 2, 'another person with the same name'); assert.deepEqual(c.profiles.map((p) => p.name).sort(), ['Ana', 'Ana (2)', 'Bea']);
});
test('a link from before 1.54 (in the shared record) is taken over; a client this phone cannot open is left alone', async () => {
  const keys = await keysOf(), d = device('phone', keys), p = d.add('Ana', { bust: 38 });
  const c = await d.store.create('client', { name: 'Ana', profile: p.id }); await d.store.create('measurement', { client: c.id, date: '2026-12-20', unit: 'in', from: 'dressmaker', values: { bust: toJSON(R('38')), waist: toJSON(R('26')), hip: toJSON(R('36')) } });
  await d.link(); assert.deepEqual([(await d.clients()).length, (await d.sets(c.id)).length, d.links[p.id].client], [1, 1, c.id]);
  const rec = await d.store.backend.get(c.id); await d.store.backend.put({ ...rec, body: { iv: 'AAAAAAAAAAAAAAAA', ct: rec.body.iv } }); p.m.bust = 40; await d.link();
  assert.deepEqual([(await d.clients()).length, d.profiles.length, (await d.sets(c.id)).length], [0, 1, 1]);
});
test('the session keeps the links sealed: no name or measurement in the clear on the device; one run at a time', async () => {
  const keys = await keysOf(), d = device('phone', keys), box = memoryKv(); d.add('Made-up Ana', { bust: 38 });
  const S = { user: 'owner', box, all: keys, store: d.store, ctx: { profiles: () => d.profiles.map((p) => ({ ...p })), newProfile: d.app.add, changeProfile: d.app.change, defaults: DEFAULTS, isSample: () => false } };
  await linkProfiles(S); const kept = JSON.stringify(await box.get('links:owner')); assert.ok(kept && !kept.includes('Ana'));
  const c = (await d.store.list('client'))[0]; assert.equal(await profileOf(S, c.id), d.profiles[0].id); assert.equal(await profileOf(S, 'nobody'), null);
  S.all = await keysOf(); S.all.old = []; await linkProfiles(S); assert.equal((await d.clients()).length, 1, 'links nothing opens any more: found again by name and measurements');
  const locks = []; Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, value: { request: async (n, fn) => { locks.push(n); return fn(); } } });
  try { await linkProfiles(S); assert.deepEqual(locks, ['bodice-studio-links']); } finally { delete globalThis.navigator.locks; }
  S.ctx = {}; await linkProfiles(S); // no Dressmaker to link to
});
