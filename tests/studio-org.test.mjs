// The organizations (story 11.9; specs organization, studio-roles, studio-data): an ID that is signed and gives no access, a branch
// for each, a device let in when it was approved, several on one phone, and the log without what stays private. Made-up business only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../js/studio/org.js';
import * as K from '../js/studio/link.js';
import * as Rooms from '../js/studio/rooms.js';
import { selfOf } from '../js/studio/self.js';
import { remote } from '../js/studio/sync.js';
import { newKeyPair, url64 } from '../js/studio.js';
import { kv, memoryKv } from '../js/kv.js';
import { everyStudio, everyStudioBack } from '../js/studio/whole.js';
import { phone, newKeys } from './helpers/phone.mjs';
import { fakeGitHub } from './helpers/github.mjs';

const repo = { owner: 'me', repo: 'app' }, at = (gh) => (branch) => remote({ token: 't', repo, branch, fetchFn: gh.fetch }), PATH = K.KEYS_PATH;
/** A device that knows its place by what link.js join told it. */
async function device(name, appDev = null) { const d = { device: name, appDev, me: { device: name, pair: await newKeyPair() }, keys: await newKeys() }; d.join = (rem, o = {}) => K.join({ rem, me: d.me, user: name, keys: d.keys, appDev, ...o }); return d; }

test('an ID has eight letters and figures that nobody takes for another, and is read back however it is typed', () => {
  const ids = Array.from({ length: 300 }, O.newId); assert.equal(new Set(ids).size, 300); for (const id of ids) { assert.match(id, /^[2-9A-HJ-NP-Z]{8}$/); assert.equal(O.idFrom(O.spoken(id)), id); assert.equal(O.idOn(O.branchOf(id)), id); }
  assert.equal(O.idFrom(' k7qx 3mpa '), 'K7QX3MPA'); for (const bad of ['', null, 'K7QX', 'K7QX-3MP0', 'K7QX-3MPAA', 'K7QX-3MPI']) assert.equal(O.idFrom(bad), null, String(bad)); assert.equal(O.idOn(O.FIRST), null); assert.equal(O.spoken('K7QX3MPA'), 'K7QX-3MPA');
});
test('the Studio there is becomes the first organization; a second one has a branch and keys of its own, and neither reads the other', async () => {
  const gh = fakeGitHub(), b = at(gh), ana = await device('ana'), first = b(O.FIRST); assert.deepEqual([await O.placeFor(b, 'AAAA2222', PATH), await O.findOrg(b, 'AAAA2222', PATH)], [O.FIRST, null]);
  const j = await ana.join(first, { org: 'AAAA2222' }); assert.equal(j.file.org.id, 'AAAA2222'); assert.equal(await O.findOrg(b, 'AAAA2222', PATH), O.FIRST);
  const bea = await device('bea'), to = await O.placeFor(b, 'BBBB3333', PATH); assert.equal(to, 'org-bbbb3333'); const k = await bea.join(b(to), { org: 'BBBB3333' }); assert.deepEqual([k.state, k.role, k.file.org.id], ['in', 'owner', 'BBBB3333']);
  assert.equal(await O.findOrg(b, 'BBBB3333', PATH), to); assert.deepEqual((await O.branchesOf(b)).sort(), [to, O.FIRST].sort()); assert.ok(Object.keys(gh.json(PATH, to).devices).join() === 'bea' && Object.keys(gh.json(PATH).devices).join() === 'ana');
  assert.equal((await (await device('cora')).join(b(to), { make: false })).state, 'asked', 'whoever knows the ID can only ask'); await assert.rejects(K.ownerFile(b(to), ana.me), (e) => e.stranger === true, 'and the owner of one is nobody in the other');
  await b(to).drop(); assert.ok(!gh.refs.has(to)); await b(to).drop(); gh.before = () => 500; await assert.rejects(b(O.FIRST).drop(), /deleting its files failed/);
});
test('the ID is the owner\'s word: one from before 1.58 gets it at the owner\'s next sync, an ID that somebody else wrote counts for nothing, and it never changes', async () => {
  const gh = fakeGitHub(), rem = at(gh)(O.FIRST), ana = await device('ana', 'app-1'), { file } = await ana.join(rem); const was = file.org.id; assert.match(was, /^.{8}$/);
  gh.write(PATH, JSON.stringify({ ...gh.json(PATH), org: { id: 'HACKED22' } })); assert.equal((await K.signedFile(rem, ana.me)).org.id, was, 'beside the word it is anyone\'s'); assert.equal(await O.findOrg(at(gh), 'HACKED22', PATH), null);
  gh.write(PATH, '{"v":1,"devices":{},"word":"{}","sig":"x"}'); assert.equal(await O.findOrg(at(gh), was, PATH), null, 'a list nobody signed has no ID'); const again = await ana.join(rem); assert.equal(again.file.org.id, was, 'the owner puts it back');
  gh.down = true; await assert.rejects(O.findOrg(at(gh), was, PATH), /internet/);
});
test('let in with the approval: the key that was compared is enough, also for a role that sees money; known without a role, it gets one later without asking', async () => {
  const gh = fakeGitHub(), rem = at(gh)(O.FIRST), ana = await device('ana', 'app-ana'), mia = await device('mia', 'app-mia'), leo = await device('leo', 'app-leo'); await ana.join(rem);
  const key = (d) => ({ appDev: d.appDev, device: d.device, pub: url64(d.me.pair.publicRaw) }); assert.throws(() => K.vouch(rem, ana.me, key(mia), 'queen'), /Not a role/);
  await K.vouch(rem, ana.me, key(mia), 'accounting'); const m = await mia.join(rem, { ask: 'given', make: false }); assert.deepEqual([m.state, m.role, !!m.keys.finance], ['in', 'accounting', true]); assert.equal(Object.keys(gh.json(PATH).requests ?? {}).length, 0, 'and nobody asked');
  let { file } = await K.vouch(rem, ana.me, key(leo)); assert.equal((await K.deviceState(file, 'app-leo')).state, 'known'); assert.equal((await K.deviceState(file, 'app-leo')).code, await K.safetyCode(leo.me.pair.publicRaw)); assert.equal((await leo.join(rem, { ask: 'given', make: false })).state, 'out', 'in none');
  await assert.rejects(K.vouch(rem, mia.me, key(leo), 'owner'), /Only the Studio's owner/);
  ({ file } = await K.giveRole(rem, ana.me, { appDev: 'app-leo' }, 'designer')); assert.equal((await K.deviceState(file, 'app-leo')).state, 'in'); const l = await leo.join(rem, { ask: 'given', make: false }); assert.deepEqual([l.state, l.role], ['in', 'designer']);
  // someone with the token asks in Leo's name, with another key: it waits for the owner's tap, with its own code
  const other = await device('leo-2', 'app-leo'); await other.join(rem); file = await K.ownerFile(rem, ana.me); const st = await K.deviceState(file, 'app-leo'); assert.equal(st.state, 'asking'); assert.notEqual(st.code, await K.safetyCode(leo.me.pair.publicRaw)); await K.welcome(rem, ana.me, file); assert.ok(!(await K.ownerFile(rem, ana.me)).devices['leo-2']);
  await K.unask(rem, other.me); await K.unask(rem, other.me); assert.equal(Object.keys(gh.json(PATH).requests).length, 0);
  // the same approved device set up again, with a new id in the Studio: the earlier one goes; taken out, it is no longer known
  await K.vouch(rem, ana.me, { ...key(other), appDev: 'app-leo' }, 'seamstress'); file = await K.ownerFile(rem, ana.me); assert.deepEqual(Object.keys(file.devices).sort(), ['ana', 'leo-2', 'mia']); ({ file } = await K.takeOut(rem, ana.me, { appDev: 'app-leo' })); assert.deepEqual([(await K.deviceState(file, 'app-leo')).state, file.known['app-leo']], ['none', undefined]);
});
test('a device that only takes sends nothing, until it may', async () => {
  const gh = fakeGitHub(), rem = at(gh)(O.FIRST), ana = await phone('ana', 'Ana'), bea = await phone('bea', 'Bea'), me = async (d) => ({ device: d.S.device, pair: await newKeyPair() }), am = await me(ana), bm = await me(bea), j = await K.join({ rem, me: am, user: 'u', keys: ana.S.all });
  ana.S.setKeys(j.keys); await ana.S.store.create('client', { name: 'Made-up Rosa' }); await ana.S.whole.resendAll(); const round = (d, more = {}) => K.syncRound({ rem, box: d.S.box, store: d.S.whole, keys: d.S.all, device: d.S.device, ...more }); await round(ana);
  await K.vouch(rem, am, { appDev: 'b', device: 'bea', pub: url64(bm.pair.publicRaw) }, 'owner'); const k = await K.join({ rem, me: bm, user: 'u', keys: bea.S.all, appDev: 'b' }); await bea.S.store.create('client', { name: 'Made-up Mila' }); bea.S.setKeys(await K.keepOld(k.keys, bea.S.all, { own: true })); await bea.S.whole.resendAll();
  const from = await bea.S.whole.origins('client'); assert.ok([...from.values()].every((x) => x.here && x.alone)); const got = await round(bea, { send: false }); assert.deepEqual([got.sent, got.received], [0, 1]); assert.ok(!gh.paths().some((p) => p.startsWith('ops/bea')));
  const now = await bea.S.whole.origins('client'); assert.deepEqual([...now.values()].map((x) => [x.here, x.alone]).sort(), [[false, false], [true, true]]); assert.equal((await round(bea)).sent, 1); assert.ok([...(await bea.S.whole.origins('client')).values()].every((x) => !x.alone));
});

// ---------- on the phone ----------
test('each organization has a room of its own on a phone; the first keeps the names there were; one is open for each person', async () => {
  const gone = [], keys = []; assert.deepEqual([Rooms.rooms(), Rooms.openRoom('ana'), Rooms.inRoom('db', ''), Rooms.inRoom('db', 'k7qx3mpa'), Rooms.roomFor('K7QX3MPA')], [[''], '', 'db', 'db-k7qx3mpa', 'k7qx3mpa']);
  Rooms.addRoom('k7qx3mpa'); Rooms.addRoom('k7qx3mpa'); Rooms.addRoom(''); assert.deepEqual(Rooms.rooms(), ['', 'k7qx3mpa']); Rooms.chooseRoom('ana', 'k7qx3mpa'); assert.deepEqual([Rooms.openRoom('ana'), Rooms.openRoom('bea')], ['k7qx3mpa', '']); Rooms.chooseRoom('bea', 'never-there'); assert.equal(Rooms.openRoom('bea'), '');
  Rooms.noteShared('k7qx3mpa', true); Rooms.noteShared('k7qx3mpa', true); Rooms.noteShared('', false); assert.ok(Rooms.isShared('k7qx3mpa') && !Rooms.isShared('')); Rooms.noteShared('', true); Rooms.noteShared('', false); assert.ok(!Rooms.isShared(''));
  const idb = { deleteDatabase: (n) => { gone.push(n); const r = {}; setTimeout(() => r.onsuccess()); return r; } }; await Rooms.dropRoom('k7qx3mpa', ['a', 'b'], { idb, drop: (k) => keys.push(k) }); assert.deepEqual([gone, keys, Rooms.rooms(), Rooms.openRoom('ana'), Rooms.isShared('k7qx3mpa')], [['a-k7qx3mpa', 'b-k7qx3mpa'], ['a-k7qx3mpa', 'b-k7qx3mpa'], [''], '', false]);
  // one that was left is not opened again by what was still at it, until it is begun again
  const asked = [], real = { open: (...x) => asked.push(x.join()) }, files = Rooms.filesOf('k7qx3mpa', real); assert.throws(() => files.open('a-k7qx3mpa', 1), /not on this phone any more/); await assert.rejects(kv('a-k7qx3mpa', files).get('org'), /not on this phone any more/); Rooms.filesOf('', real).open('a', 1);
  assert.equal(Rooms.beginRoom('k7qx3mpa'), 'k7qx3mpa'); files.open('a-k7qx3mpa', 1); await Rooms.dropRoom('k7qx3mpa', [], { idb }); assert.throws(() => files.open('a-k7qx3mpa', 1)); Rooms.addRoom('k7qx3mpa'); files.open('a-k7qx3mpa', 2); await Rooms.dropRoom('k7qx3mpa', [], { idb }); assert.deepEqual(asked, ['a,1', 'a-k7qx3mpa,1', 'a-k7qx3mpa,2']);
});
test('a device is the same one in every organization: its id and key pair are made once', async () => {
  const box = memoryKv(), a = await selfOf(box, 'AB+/c='), b = await selfOf(box, 'other'); assert.equal(a.device, 'AB-_c'); assert.deepEqual([b.device, url64(b.pair.publicRaw)], [a.device, url64(a.pair.publicRaw)]); assert.match((await selfOf(memoryKv())).device, /^[0-9a-f]{8}$/);
  await box.put('pair', null); const c = await selfOf(box); assert.equal(c.device, a.device); assert.notEqual(url64(c.pair.publicRaw), url64(a.pair.publicRaw), 'a pair that cannot be read is made anew');
});
test('the own backup has every organization of the phone, and puts each back in its own room', async () => {
  const a = await phone('ana', 'Ana'), b = await phone('ana', 'Ana'), copy = { box: memoryKv(), key: null }, by = { '': a.S, k7qx3mpa: b.S }; b.S.room = 'k7qx3mpa'; b.S.org = { id: 'K7QX3MPA', branch: 'org-k7qx3mpa' }; await a.S.store.create('client', { name: 'Made-up Rosa' }); await b.S.store.create('client', { name: 'Made-up Mila' }); await b.S.store.create('client', { name: 'Made-up Nora' });
  const studio = async (make, room) => by[room] ?? null; assert.equal(await everyStudio(async () => null, copy), null); assert.equal((await everyStudio(studio, copy)).head.rooms, undefined, 'one organization: as before');
  Rooms.addRoom('k7qx3mpa'); const all = await everyStudio(studio, copy); assert.equal(all.counts.records, 3); assert.deepEqual(Object.keys(all.head.rooms), ['k7qx3mpa']); assert.deepEqual(all.head.rooms.k7qx3mpa.org, b.S.org); assert.ok([...all.things.keys()].some((k) => k.startsWith('o:k7qx3mpa:r:')));
  const apart = await b.S.store.create('client', { name: 'Made-up Olga' }, { local: true }), marked = (await everyStudio(studio, copy)).things.get(`o:k7qx3mpa:r:${apart.id}`); await b.S.store.setLocal([apart.id], 'match'); assert.notEqual((await everyStudio(studio, copy)).things.get(`o:k7qx3mpa:r:${apart.id}`).v, marked.v, 'whether a client stays on the phone is in the backup too'); all.things.set(`o:k7qx3mpa:r:${apart.id}`, marked);
  const n = await phone('new', 'Ana'), m = await phone('new', 'Ana'), to = { '': n.S, k7qx3mpa: m.S }; for (const x of [n.S, m.S]) x.setOrg = async (o) => { x.org = o; }; const head = JSON.parse(JSON.stringify(all.head)), back = await everyStudioBack(async (make, room) => to[room], head); for (const [k, x] of all.things) await back.take(k, await x.get()); await back.take('o:aaaa2222:r:x', {}); // of an organization that is not in it
  assert.deepEqual((await back.links()).length, 2); assert.deepEqual(await back.end((theirs, mine) => ({ ...mine, ...theirs })), { restored: 4, unread: 0 }); assert.deepEqual([await n.clients(), await m.clients(), await m.alone()], [['Made-up Rosa'], ['Made-up Mila', 'Made-up Nora'], ['Made-up Olga']]);
});
