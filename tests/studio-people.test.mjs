// One list of clients (story 11.0 §1C, §2B): the Dressmaker's profiles and the Studio's clients, kept the same on one device
// and between devices, whichever side a name or a measurement was changed on. Made-up clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, newScopeKey } from '../js/studio/store.js';
import { hlcClock } from '../js/studio/sync.js';
import { toJSON, R } from '../js/studio/money.js';
import { memoryKv } from '../js/studio/link.js';
import { currentOf, linkUp, linkProfiles, linkDue, profileOf } from '../js/studio/people.js';
import { KEYS, allOf, asSet, keyIn, draftName, isStart, parted } from '../js/studio/drafting.js';
import { cleanBody, give, take } from '../js/profiles.js';
import { clientFitting, nextOf } from '../js/studio/fittings.js';
import { measureName, inOrder } from '../js/studio/measures.js';
import { today, plusDays } from '../js/day.js';

const DEFAULTS = { bust: 34, waist: 26, hip: 36, height: 66 };
/** A device: its Dressmaker (profiles, as js/app.js keeps them) and its Studio store. */
function device(name, keys, { room = 99 } = {}) {
  const d = { profiles: [], links: {}, n: 0, store: openStore({ keys, device: name, user: name, clock: hlcClock(name) }) };
  const unique = (want, self) => { let t = want, i = 2; while (d.profiles.some((p) => p !== self && p.name === t)) t = `${want} (${i++})`; return t; };
  d.add = (n, m = {}) => { const p = { id: `${name}-${++d.n}`, name: n, m: { ...DEFAULTS, ...m } }; d.profiles.push(p); return p; };
  d.app = {
    add: (n, { m, body }, fitting = '') => { if (d.profiles.length >= room) return null; const p = d.add(unique(n)); give(p, m, DEFAULTS); p.body = cleanBody(body); p.fitting = fitting; return { id: p.id, name: p.name }; },
    drop: (id) => { d.profiles = d.profiles.filter((x) => x.id !== id); },
    change: (id, { name: to, m, body, fitting }) => { const p = d.profiles.find((x) => x.id === id); d.changes = (d.changes ?? 0) + 1; if (to) p.name = unique(to, p); if (m) give(p, m, DEFAULTS); if (body) p.body = cleanBody({ ...p.body, ...body }); if (fitting !== undefined) p.fitting = fitting; return { id, name: p.name }; },
  };
  d.link = async () => { d.links = await linkUp({ store: d.store, links: d.links, profiles: d.profiles.map((p) => ({ ...p, m: { ...p.m } })), app: d.app, defaults: DEFAULTS, sample: (p) => p.name === 'Class sample' && ['bust', 'waist', 'hip'].every((k) => p.m[k] === DEFAULTS[k]) }); return d.links; };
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
  assert.equal(more.length, 0); assert.equal(set.from, 'dressmaker'); assert.deepEqual(currentOf([set]), { bust: 38 }, 'the waist and hip that every draft begins with are not hers');
  assert.equal((await d.store.list('measurement')).length, 2, 'the profile still at the starting measurements has none of its own');
  const p = d.profiles.find((x) => x.name === 'Bea'); assert.deepEqual([p.m.bust, p.m.waist, p.m.hip], [40, 32, 36]);
});
test('a measurement or a name changed on either side reaches the other, one by one, the earlier sets kept', async () => {
  const d = device('phone', await keysOf()), p = d.add('Ana', { bust: 38 }); await d.link(); const c = (await d.store.list('client'))[0];
  p.m.waist = 30; p.name = 'Ana M.'; await d.link();
  assert.equal((await d.store.get(c.id)).name, 'Ana M.'); let sets = await d.sets(c.id); assert.equal(sets.length, 2); assert.deepEqual(currentOf(sets), { bust: 38, waist: 30 });
  await d.measure(c.id, { hip: 101.6 }, '2099-01-01', 'cm'); await d.store.update(c.id, { name: 'Ana Marie' }); await d.link();
  assert.equal(p.m.hip, 40, 'centimetres, exact'); assert.equal(p.name, 'Ana Marie'); assert.equal((await d.sets(c.id)).length, 3);
  // both sides at once: the profile's own change wins, the Studio's other ones stay
  await d.measure(c.id, { bust: 41, waist: 33 }, '2099-01-02'); p.m.bust = 39; await d.link(); sets = await d.sets(c.id);
  assert.deepEqual(currentOf(sets), { bust: 39, waist: 33, hip: 40 }); assert.deepEqual([p.m.bust, p.m.waist, p.m.hip], [39, 33, 40]); const n = sets.length; await d.link(); assert.equal((await d.sets(c.id)).length, n);
  // a name another profile already has here keeps its number here, and does not go back
  d.add('Cory', { bust: 50 }); await d.link(); await d.store.update(c.id, { name: 'Cory' }); await d.link(); await d.link(); assert.equal(p.name, 'Cory (2)'); assert.equal((await d.store.get(c.id)).name, 'Cory');
});
test('a measurement counts once it was typed, also when it comes to what every draft begins with; before 1.56.0 nobody noted that', async () => {
  const d = device('phone', await keysOf()), p = d.add('Ana'); await d.link(); const c = (await d.store.list('client'))[0]; assert.equal((await d.sets(c.id)).length, 0, 'nothing measured yet');
  take(p, ['hip']); await d.link(); assert.deepEqual(currentOf(await d.sets(c.id)), { hip: 36 }); take(p, ['waist', 'hip']); await d.link(); assert.deepEqual([currentOf(await d.sets(c.id)), p.taken, (await d.sets(c.id)).length], [{ hip: 36, waist: 26 }, ['hip', 'waist'], 2]);
});
test('reset to the sample: none of it is the client\'s any more, on every device, and the earlier set stays; measured again it is', async () => {
  const keys = await keysOf(), a = device('a', keys), b = device('b', keys), p = a.add('Ana', { bust: 38, cuff: 9 }); take(p, ['bust', 'hip', 'cuff']); p.body = { neck: 14 }; await a.link(); await meet(a, b); await b.link();
  const q = b.profiles[0], c = (await a.store.list('client'))[0]; assert.deepEqual([q.m.bust, q.m.cuff, q.taken], [38, 9, ['bust', 'hip', 'cuff']]);
  Object.assign(p, { m: { ...DEFAULTS }, taken: [], cleared: true }); await a.link(); const sets = (await a.sets(c.id)).sort((x, y) => x.created.localeCompare(y.created)); assert.deepEqual([sets.length, sets[1].values.bust, sets[1].values.hip, sets[1].values.waist, sets[1].values.neck, sets[0].values.bust], [2, null, null, undefined, '14', '38']);
  await meet(a, b); await b.link(); assert.deepEqual([q.m.bust, q.m.hip, 'cuff' in q.m, q.taken, q.body.neck], [34, 36, false, [], 14], 'the others stay');
  for (const d of [a, b]) { const n = (await d.sets(c.id)).length; d.changes = 0; await d.link(); await d.link(); assert.deepEqual([(await d.sets(c.id)).length, d.changes], [n, 0]); }
  q.m.bust = 37; take(q, ['bust']); await b.link(); await meet(a, b); await a.link(); assert.deepEqual([p.m.bust, p.taken, p.m.hip], [37, ['bust'], 36]);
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
  const rec = await d.store.backend.get(c.id); await d.store.backend.write([[{ ...rec, body: { iv: 'AAAAAAAAAAAAAAAA', ct: rec.body.iv } }]]); p.m.bust = 40; await d.link();
  assert.deepEqual([(await d.clients()).length, d.profiles.length, (await d.sets(c.id)).length], [0, 1, 1]);
});
test('the session keeps the links sealed: no name or measurement in the clear on the device; one run at a time', async () => {
  const keys = await keysOf(), d = device('phone', keys), box = memoryKv(); d.add('Made-up Ana', { bust: 38 });
  const S = { user: 'owner', box, all: keys, store: d.store, ctx: { profiles: () => d.profiles.map((p) => ({ ...p })), newProfile: d.app.add, changeProfile: d.app.change, defaults: DEFAULTS, isSample: () => false }, room: '', profiles: () => S.ctx.profiles?.() ?? null };
  await linkProfiles(S); const kept = JSON.stringify(await box.get('links:owner')); assert.ok(kept && !kept.includes('Made-up'));
  const c = (await d.store.list('client'))[0]; assert.deepEqual(await profileOf(S, c.id), d.profiles[0]); assert.equal(await profileOf(S, 'nobody'), null);
  // brought together again only when one of both sides changed (session.js says so for the Studio's)
  assert.ok(!linkDue(S)); S.unlinked = true; assert.ok(linkDue(S)); await linkProfiles(S); assert.ok(!linkDue(S)); d.profiles[0].fitting = '2027-02-01'; assert.ok(linkDue(S));
  S.all = await keysOf(); S.all.old = []; await linkProfiles(S); assert.equal((await d.clients()).length, 1, 'links nothing opens any more: found again by name and measurements');
  const locks = []; Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, value: { request: async (n, fn) => { locks.push(n); return fn(); } } });
  try { await linkProfiles(S); assert.deepEqual(locks, ['bodice-studio-links']); } finally { delete globalThis.navigator.locks; }
  S.ctx = {}; await linkProfiles(S); assert.equal(await profileOf(S, c.id), null); // no Dressmaker to link to
});

// ---------- every measurement of the drafting (story 11.5) ----------
test('the drafting\'s measurements stand in the same sets, each under its own name; the same one of the body is one on both sides', () => {
  assert.deepEqual(['bust', 'waistHipLevel', 'riser', 'waistKnee', 'kneeLevel', 'frontWaistLength', 'sleeveLength', 'kWaist'].map(keyIn), ['bust', 'waistToHip', 'crotchDepth', 'waistToKnee', 'waistToKnee', 'frontWaistLength', 'draft:sleeveLength', 'draft:kWaist']);
  // the Studio's own sleeve length is the arm's, the drafting's is what the sleeve is made to
  assert.deepEqual(['sleeveLength', 'draft:sleeveLength', 'frontWaistLength', 'draft:riser', 'draft:gone', 'bust', 'custom:Knee height'].map(draftName), [null, 'Sleeve length', 'Front Waist Length', 'Riser (crotch depth)', null, null, null]);
  assert.deepEqual(['waistToHip', 'neckline', 'draft:cuff', 'custom:Knee height'].map(measureName), ['Waist to hip (waist-hip level)', 'Neckline', 'Cuff', 'Knee height']);
  assert.deepEqual(inOrder(['custom:Knee height', 'draft:cuff', 'neckline', 'hip', 'bust']), ['bust', 'hip', 'neckline', 'draft:cuff', 'custom:Knee height']);
  const all = allOf({ m: { bust: 36, cuff: 9, unknown: 4, waist: NaN }, body: { neck: 14, wrist: null } }); assert.deepEqual(all, { bust: 36, cuff: 9, 'body:neck': 14, 'body:wrist': null }); assert.deepEqual(parted(all), { m: { bust: 36, cuff: 9 }, body: { neck: 14, wrist: null } });
  assert.deepEqual([allOf({}), parted({}), keyIn('body:neck'), keyIn('body:custom:Nape')], [{}, { m: {}, body: {} }, 'neck', 'custom:Nape']);
  assert.ok(isStart('cuff', 10, {}) && isStart('cuff', 6.5, {}) && isStart('bust', 34, DEFAULTS)); assert.ok(!isStart('cuff', 9, {}) && !isStart('bust', 35, DEFAULTS));
  for (const k of KEYS) assert.ok(measureName(keyIn(k)), k);
});
test('a set is in the unit its measurements are taken in, and turned exactly into the other one', () => {
  const cm = asSet({ kWaist: 48.5, kHip: 58 }); assert.equal(cm.unit, 'cm'); assert.deepEqual(currentOf([{ date: '2027-01-01', ...cm }]), { kWaist: 48.5, kHip: 58 });
  const both = asSet({ bust: 36.25, kWaist: 48.5 }); assert.equal(both.unit, 'in'); assert.deepEqual(currentOf([{ date: '2027-01-01', ...both }]), { bust: 36.25, kWaist: 48.5 });
  assert.deepEqual(asSet({}), { unit: 'in', values: {} });
});
test('every measurement of a client goes both ways, one by one; what the drafting only begins with is nobody\'s', async () => {
  const d = device('phone', await keysOf()), p = d.add('Ana', { bust: 38, neckline: 15, cuff: 9, sleeveLength: 22.5, kWaist: 48 }); await d.link();
  const c = (await d.store.list('client'))[0], [set] = await d.sets(c.id);
  assert.deepEqual(Object.keys(set.values).sort(), ['bust', 'draft:cuff', 'neckline'], 'the sleeve length and the child\'s waist are the examples of their styles, the waist and hip the sample\'s');
  await d.measure(c.id, { waistToHip: 8, backChest: 14.5, 'draft:cuff': 9.5, thigh: 22 }); await d.link();
  assert.deepEqual([p.m.waistHipLevel, p.m.backChest, p.m.cuff, p.m.bust, p.m.thigh], [8, 14.5, 9.5, 38, undefined]);
  p.m.neckline = 15.5; await d.link(); const now = currentOf(await d.sets(c.id)); assert.deepEqual([now.neckline, now.backChest, now.waistHipLevel], [15.5, 14.5, 8]);
  const n = (await d.sets(c.id)).length; await d.link(); assert.equal((await d.sets(c.id)).length, n, 'nothing goes round in circles');
  // the knee level of a skirt and that of trousers are one: the one that was changed counts, and the other follows
  p.m.kneeLevel = 21; await d.link(); assert.equal(p.m.waistKnee, 21); p.m.waistKnee = 23; await d.link(); assert.equal(p.m.kneeLevel, 23); assert.equal(currentOf(await d.sets(c.id)).kneeLevel, 23);
});
test('a phone that linked only bust, waist and hip so far (before 1.56.0) brings its other measurements once', async () => {
  const d = device('phone', await keysOf()), p = d.add('Ana', { bust: 38, frontChest: 12.5 }), c = await d.store.create('client', { name: 'Ana' }); await d.measure(c.id, { bust: 38, waist: 26, hip: 36 }, '2026-12-01');
  d.links = { [p.id]: { client: c.id, mine: 'Ana', theirs: 'Ana', values: { bust: 38, waist: 26, hip: 36 } } }; await d.link(); await d.link();
  const sets = await d.sets(c.id); assert.equal(sets.length, 2); assert.equal(currentOf(sets).frontChest, 12.5);
});
test('the others (neck, wrist, one of their own) are taken in the Dressmaker too: in the client\'s sets, on the other phone, and gone when they are emptied', async () => {
  const keys = await keysOf(), a = device('a', keys), b = device('b', keys), p = a.add('Ana', { bust: 38 }); p.body = { neck: 14, 'custom:Nape to waist': 15.5 }; await a.link();
  const c = (await a.store.list('client'))[0], [set] = await a.sets(c.id); assert.deepEqual([set.values.neck, set.values['custom:Nape to waist'], set.from], ['14', '31/2', 'dressmaker']);
  await meet(a, b); await b.link(); const q = b.profiles[0]; assert.deepEqual([q.body, q.m.bust], [{ neck: 14, 'custom:Nape to waist': 15.5 }, 38]);
  q.body = { ...q.body, neck: null, wrist: 6.25 }; await b.link(); await meet(a, b); await a.link(); assert.deepEqual(p.body, { neck: null, 'custom:Nape to waist': 15.5, wrist: 6.25 });
  const sets = (await a.sets(c.id)).sort((x, y) => x.created.localeCompare(y.created)); assert.deepEqual([sets.length, sets[1].values.neck, sets[0].values.neck, sets[1].values.wrist], [2, null, '14', '25/4'], 'taken out that day; what it was is kept with its day');
  for (const d of [a, b]) { const n = (await d.sets(c.id)).length; d.changes = 0; await d.link(); await d.link(); assert.deepEqual([(await d.sets(c.id)).length, d.changes], [n, 0], 'nothing goes round in circles'); }
  p.body = { ...p.body, neck: 14.5 }; await a.link(); assert.equal(currentOf(await a.sets(c.id))['body:neck'], 14.5); // taken again
});
test('what was typed in the Studio before 1.56.0 is in the client\'s profile, in inches, one of their own by a clean name', async () => {
  const d = device('phone', await keysOf()), p = d.add('Ana', { bust: 38 }); await d.link(); const c = (await d.store.list('client'))[0];
  await d.measure(c.id, { neck: 35.56, 'custom:Nape  to waist': 38.1, crotchDepth: 25.4, oddity: 3 }, '2099-01-01', 'cm'); await d.link(); assert.deepEqual([p.body, p.m.riser], [{ neck: 14, 'custom:Nape to waist': 15 }, 10]);
  const n = (await d.sets(c.id)).length; d.changes = 0; await d.link(); assert.deepEqual([(await d.sets(c.id)).length, d.changes], [n, 0]); // the other spelling is not another measurement
});

// ---------- the next fitting, one day on both sides ----------
test('a client\'s next fitting is the first of their orders\' and their own, from today on', () => {
  const fits = { a: [{ date: '2027-01-02', next: '2027-01-20', nextTime: '14:00' }], b: [{ date: '2027-01-02', next: '2027-01-10' }, { date: '2027-01-10' }] }, order = (id, more = {}) => ({ id, client: 'c', stage: 'Fitting', ...more });
  const at = (client, orders, day = '2027-01-05') => clientFitting({ id: 'c', ...client }, { orders, fits: (o) => fits[o.id], day });
  assert.deepEqual(at({}, [order('a'), order('b')]), { on: '2027-01-20', time: '14:00', order: order('a'), fitting: fits.a[0] }, 'the one on the 10th was held');
  assert.equal(at({ fitting: '2027-01-08' }, [order('a')]).on, '2027-01-08'); assert.equal(at({ fitting: '2027-01-08' }, [order('a')], '2027-01-09').on, '2027-01-20');
  for (const gone of [{ stage: 'Delivered' }, { archived: true }, { client: 'another' }]) assert.equal(at({}, [order('a', gone)]), null);
  assert.equal(nextOf([]), null);
});
test('a fitting set in the Dressmaker shows in the Studio, and one arranged in an order shows in the Dressmaker; changed on either side it is one day', async () => {
  const d = device('phone', await keysOf()), day = today(), on = (n) => plusDays(day, n), p = d.add('Ana', { bust: 38 }); p.fitting = on(5); await d.link();
  const c = (await d.store.list('client'))[0], of = async () => (await d.store.get(c.id)).fitting; assert.equal(await of(), on(5));
  p.fitting = on(6); await d.link(); assert.equal(await of(), on(6)); await d.store.update(c.id, { fitting: on(7) }); await d.link(); assert.equal(p.fitting, on(7));
  p.fitting = ''; await d.link(); assert.ok(!(await of())); p.fitting = plusDays(day, -3); await d.link(); assert.deepEqual([await of(), p.fitting], [null, plusDays(day, -3)], 'a day that is over stays where it was written');
  // an order arranges one: the Dressmaker shows it, and a change there moves that appointment
  const o = await d.store.create('order', { number: 'ORD-1', client: c.id, stage: 'Fitting' }), f = await d.store.create('fitting', { orderId: o.id, date: day, next: on(3), nextTime: '10:00' });
  await d.link(); assert.equal(p.fitting, on(3)); p.fitting = on(4); await d.link(); assert.deepEqual([(await d.store.get(f.id)).next, (await d.store.get(f.id)).nextTime, await of()], [on(4), '10:00', null]); await d.link(); assert.equal(p.fitting, on(4));
  // changed on both sides: the day from the Dressmaker is the client's own, the order keeps its own, and the first one shows
  await d.store.update(f.id, { next: on(9) }); p.fitting = on(8); await d.link(); await d.link(); assert.deepEqual([await of(), (await d.store.get(f.id)).next, p.fitting], [on(8), on(9), on(8)]);
  await d.store.create('client', { name: 'Bea', fitting: on(2) }); await d.link(); assert.equal(d.profiles.find((x) => x.name === 'Bea').fitting, on(2)); await d.link(); assert.equal((await d.store.list('client')).find((x) => x.name === 'Bea').fitting, on(2));
});
