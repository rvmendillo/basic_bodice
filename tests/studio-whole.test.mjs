// The Studio in a person's own copy (story 11.6; spec own-copies): all of it for whoever sees all of it, nothing of the money
// for a role without it, and back on another phone with what was newer there kept, and the owner the owner again. Also which
// of a copy's profiles is which one here. Made-up business and clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { hlcClock, remote } from '../js/studio/sync.js';
import * as K from '../js/studio/link.js';
import { studioThings, studioBack, putBack } from '../js/studio/whole.js';
import { backup, readBackup } from '../js/studio/backup.js';
import { linksOf, keepLinks } from '../js/studio/people.js';
import { sameClients } from '../js/owncopy.js';
import { copyKeyFrom } from '../js/backup.js';
import { memoryKv } from '../js/kv.js';
import { newKeyPair } from '../js/studio.js';
import { sanitize, mergeProfiles, makeProfile, defaultData, isFresh, PROFILES_MAX } from '../js/profiles.js';
import { DEFAULTS } from '../js/calc.js';
import { fakeGitHub } from './helpers/github.mjs';
import { readable } from './helpers/plain.mjs';

const made = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] }), repo = { owner: 'me', repo: 'app' };
/** A phone with the Studio open, as js/studio/session.js has it, for `role`. */
async function phone(name, { role = 'owner', token = 't', keys = null } = {}) {
  const backend = memoryBackend(), clock = hlcClock(name), S = { user: 'u1', device: name, role, box: memoryKv(), place: null, me: { device: name, pair: await newKeyPair() }, ctx: { token: async () => token, repo: async () => repo }, soon: (ms) => { S.sends = ms; }, renew: () => { S.renewed = true; } };
  S.room = ''; S.org = null; S.setOrg = async (o) => { S.org = o; }; S.remote = async () => remote({ token: 't', repo }); S.profiles = () => null;
  const sees = role === 'owner' || role === 'accounting', open = (k) => openStore({ backend, keys: k, user: 'u1', device: name, clock, who: () => ({ role }) });
  S.setKeys = async (k) => { S.all = k; S.keys = sees ? k : { studio: k.studio, old: k.old.map((o) => ({ studio: o.studio })) }; S.store = open(S.keys); S.whole = open(S.all); };
  await S.setKeys(keys ?? await made());
  return S;
}
/** What a copy holds, and back from text: as it goes through GitHub. */
const written = async (S, copy = {}) => { const { things, head, counts } = await studioThings(S, copy), out = []; for (const [k, x] of things) { const v = await x.get(); if (v !== null) out.push([k, v]); } return { counts, ...JSON.parse(JSON.stringify({ things: out, head })) }; };
const into = async (S, { head, things }, links = (theirs, mine) => ({ ...mine, ...theirs })) => { const b = await studioBack(S, head); for (const [k, v] of things) await b.take(k, v); return b.end(links); };
const names = async (S, type = 'client') => (await S.store.list(type)).map((c) => c.name).sort();
async function atWork(S) {
  const c = await S.store.create('client', { name: 'Made-up Ana' }); await S.store.create('client', { name: 'Made-up Bea' }); await S.store.create('file', { kind: 'image', url: 'data:image/jpeg;base64,AAAA', w: 1, h: 1 });
  if (S.keys.finance) { await S.store.create('payment', { amount: '500' }); await S.store.create('document', { url: 'data:application/pdf;base64,AAAA' }); } await S.store.update(c.id, { phone: '0900' }); await keepLinks(S, { 'profile-1': { client: c.id, mine: 'Made-up Ana', theirs: 'Made-up Ana', values: { bust: 38 } } });
  return c;
}

test('all of it is in the copy, sealed as it was, and it is all there on a new phone', async () => {
  const S = await phone('phone'), c = await atWork(S), got = await written(S), text = JSON.stringify(got.things.filter(([k]) => !k.startsWith('k:')));
  assert.deepEqual(got.counts, { records: 3, files: 2, log: 6 }); assert.deepEqual(readable(text, 'Ana', 'Made-up', '0900', '500', 'payment', 'image', 'data:image'), ['payment'], 'the records stay sealed inside it too: only their kind is said'); assert.ok(got.things.filter(([k]) => k.startsWith('r:')).every(([, r]) => !('wait' in r) && !('sent' in r)));
  assert.deepEqual([got.head.role, got.head.back, !!got.head.keys.finance], ['owner', null, true]);
  const N = await phone('new'), done = await into(N, got); assert.deepEqual(done, { restored: 5, unread: 0 }); assert.deepEqual(await names(N), ['Made-up Ana', 'Made-up Bea']); assert.equal((await N.store.list('payment')).length, 1); assert.equal((await N.store.get(c.id)).phone, '0900'); assert.equal((await N.store.list('file'))[0].url, 'data:image/jpeg;base64,AAAA');
  assert.deepEqual(Object.keys(await linksOf(N)), ['profile-1']); assert.ok(N.renewed && N.unlinked && N.sends); const log = await N.store.history(); assert.ok(log.some((e) => e.device === 'phone' && e.action === 'update') && log.at(-1).action === 'restored' && log.at(-1).title === '5 records, 6 entries of the log', JSON.stringify(log.at(-1)));
  // what was changed since on the new phone stays; put back a second time, nothing changes
  await N.store.update(c.id, { phone: '0911' }); assert.equal((await into(N, got)).restored, 0); assert.equal((await N.store.get(c.id)).phone, '0911');
});
test('each thing keeps its mark until it changes, so a copy sends it once', async () => {
  const S = await phone('phone'), c = await atWork(S), marks = async () => new Map([...(await studioThings(S, {})).things].map(([k, x]) => [k, x.v])), a = await marks(); assert.deepEqual(await marks(), a);
  await S.store.update(c.id, { phone: '1' }); const b = await marks(), other = [...b].filter(([k, v]) => a.get(k) !== v).map(([k]) => k); assert.deepEqual(other, [`r:${c.id}`, 'l:phone/7']);
});
test('a role that sees no money has no money in its copy: no key, no record, no entry of the log', async () => {
  const keys = await made(), own = await phone('phone', { keys }), c = await atWork(own), sew = await phone('hers', { role: 'seamstress', keys });
  for (const r of await own.store.backend.all()) await sew.store.backend.write([[r, undefined]]); await sew.store.backend.keep(await own.store.backend.entries());
  const got = await written(sew); assert.equal(got.head.keys.finance, undefined); assert.ok(got.head.keys.old.every((k) => !k.finance)); assert.ok(got.things.filter(([k]) => k.startsWith('r:')).every(([, r]) => r.scope === 'studio')); assert.ok(got.things.filter(([k]) => k.startsWith('l:')).every(([, e]) => e.s === 'studio'));
  const N = await phone('new', { role: 'seamstress' }); assert.equal((await into(N, got)).unread, 0); assert.equal((await N.store.get(c.id)).name, 'Made-up Ana'); assert.equal((await N.whole.list('payment')).length, 0);
  const odd = { ...got, things: got.things.map(([k, r]) => [k, k.startsWith('r:') ? { ...r, body: { iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAA' } } : r]) }; assert.equal((await into(await phone('odd'), odd)).unread, 3);
});
test('the owner\'s copy makes a new phone the owner again; made once, and again only when the Studio forgot it', async () => {
  const gh = fakeGitHub(), was = globalThis.fetch, S = await phone('phone'), copy = { box: memoryKv(), key: await copyKeyFrom(new Uint8Array(32).fill(1)) }; globalThis.fetch = gh.fetch;
  try {
    await atWork(S); const join = async (T, o = {}) => { const j = await K.join({ rem: remote({ token: 't', repo, fetchFn: gh.fetch }), me: T.me, user: 'u1', keys: T.all, ...o }); if (j.state === 'in') { await T.setKeys(j.keys); T.place = { state: 'in', role: j.role }; } return j; };
    assert.equal((await studioThings(S, copy)).head.back, null, 'a Studio of its own has no need of it'); await join(S); const { back } = (await studioThings(S, copy)).head; assert.match(back.id, /^backup-/); const n = gh.log.length; assert.deepEqual((await studioThings(S, copy)).head.back, back); assert.equal(gh.log.length, n, 'kept');
    assert.ok(!JSON.stringify(await copy.box.get('back')).includes(back.secret)); const got = await written(S, copy); const N = await phone('new'); await into(N, got); const j = await join(N, { back: await N.box.get('back') }); assert.deepEqual([j.state, j.role, j.first], ['in', 'owner', true]); assert.equal((await N.whole.list('payment')).length, 1);
    const other = (await studioThings(S, { box: copy.box, key: await copyKeyFrom(new Uint8Array(32).fill(2)) })).head.back; assert.notEqual(other?.id, back.id, 'another passkey, another one');
    gh.down = true; assert.equal((await studioThings(S, { box: memoryKv(), key: copy.key })).head.back, null, 'without a connection: the next time');
  } finally { globalThis.fetch = was; }
});
test('a backup file is put back the same way', async () => {
  const S = await phone('phone'); await atWork(S); const pass = 'correct horse battery', text = await backup(S.whole, S.all, pass, { argon2: { m: 64, t: 1, p: 1 } }), N = await phone('new'); assert.deepEqual(await putBack(N, await readBackup(text, pass)), { restored: 5, unread: 0 }); assert.equal((await names(N)).length, 2);
  const T = await phone('tablet'); T.place = { state: 'in', role: 'owner' }; const keys = T.all; await putBack(T, { ...await readBackup(text, pass), log: undefined, back: undefined }); assert.equal(T.all, keys, 'a phone in a shared Studio keeps its keys'); assert.equal((await N.store.history()).at(-1).title, '5 records, 6 entries of the log');
});

// ---------- the profiles ----------
const P = (id, name, more = {}, m = {}) => ({ ...makeProfile(name, m), id, style: '', saleSize: '', updated: 1000, ...more }), D = (...profiles) => ({ v: 2, current: profiles[0].id, profiles, prefs: defaultData().prefs });
test('profiles from a copy: the newer of both, nothing deleted, a new phone takes them all with the settings', () => {
  assert.ok(isFresh(defaultData())); assert.ok(!isFresh(D(P('a', 'Ana')))); assert.ok(!isFresh({ ...defaultData(), profiles: [...defaultData().profiles, P('a', 'Ana')] }));
  const copy = sanitize({ ...D(P('a', 'Ana', { style: 'skirt-godet' }, { bust: 38 }), P('b', 'Bea')), prefs: { paper: 'a4' } }), first = mergeProfiles(defaultData(), copy); assert.deepEqual([first.data.profiles.map((p) => p.name), first.data.prefs.paper, first.data.current], [['Ana', 'Bea'], 'a4', 'a']);
  const here = D(P('b', 'Bea, changed here', { updated: 5000 }), P('a', 'Ana', { updated: 10, look: { sex: 'female', face: { x: 1 } } }), P('c', 'Cora')), { data, ids } = mergeProfiles(here, copy); assert.deepEqual(data.profiles.map((p) => [p.id, p.name, p.style]), [['b', 'Bea, changed here', ''], ['a', 'Ana', 'skirt-godet'], ['c', 'Cora', '']]);
  assert.deepEqual(data.profiles[1].look.face, { x: 1 }, 'the face stays on the phone it is on'); assert.deepEqual([data.current, data.prefs.paper, ids], ['b', 'letter', { a: 'a', b: 'b' }]); assert.equal(mergeProfiles(here, { ...copy, profiles: [] }).data.profiles.length, 3);
  const full = { ...D(P('x', 'X')), profiles: Array.from({ length: PROFILES_MAX }, (_, i) => P(`x${i}`, `X${i}`)) }; assert.deepEqual([mergeProfiles(full, copy).data.profiles.length, mergeProfiles(full, copy).ids], [PROFILES_MAX, {}]);
  assert.equal(mergeProfiles(defaultData(), { ...copy, profiles: [] }).data.profiles.length, 1);
});
test('the same client\'s profile, made apart on the new phone: what was worked on comes into it, with the newer measurements; two that were worked on both stay', () => {
  const theirs = { a: { client: 'c1', values: { bust: 38 } }, b: { client: 'c2', values: {} } }, mine = { q: { client: 'c1', values: { bust: 40, waist: 30, 'body:neck': 14 } }, b: { client: 'c2', values: {} } }, same = sameClients(theirs, mine); assert.deepEqual(same, { a: { id: 'q', keys: ['bust', 'waist'], body: ['neck'] } });
  const copy = sanitize(D(P('a', 'Ana', { style: 'skirt-godet', done: ['skirt-godet:1'], client: { fitting: '2027-01-05', notes: 'Left hip' } }, { bust: 38, skirtLength: 25 }))), at = (q) => mergeProfiles(D(q, P('z', 'Zoe')), copy, same);
  const one = at(P('q', 'Ana Marie', { updated: 9000, client: { fitting: '2027-01-09', notes: '' } }, { bust: 40, waist: 30 })); assert.equal(one.data.profiles.length, 2); const p = one.data.profiles[0]; assert.deepEqual([p.id, p.name, p.style, p.done, p.m.bust, p.m.waist, p.m.skirtLength, p.client], ['q', 'Ana Marie', 'skirt-godet', ['skirt-godet:1'], 40, 30, 25, { fitting: '2027-01-09', notes: 'Left hip' }]); assert.deepEqual(one.ids, { a: 'q' });
  const both = at(P('q', 'Ana', { style: 'skirt-ball' }, { bust: 40 })); assert.deepEqual(both.data.profiles.map((x) => [x.id, x.name, x.style]), [['q', 'Ana', 'skirt-ball'], ['z', 'Zoe', ''], ['a', 'Ana (2)', 'skirt-godet']]); assert.deepEqual(both.ids, { a: 'a' }); assert.equal(DEFAULTS.bust, 35.5);
  const inBoth = sanitize(D(P('a', 'Ana', { style: 'skirt-godet', body: { neck: 13, wrist: 6 } }))), joined = mergeProfiles(D({ ...P('q', 'Ana R.'), body: { neck: 14 } }), inBoth, same).data.profiles[0]; assert.deepEqual([joined.id, joined.body], ['q', { neck: 14, wrist: 6 }], 'the Studio\'s neck, and the wrist that only the copy has');
});
