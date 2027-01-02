// A person's own copies on GitHub (story 11.6; spec own-copies): what is sent and how often, what stays there, what nobody
// can read from it, and reading one back. Made-up people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyPlace, makeCopy, copyState, findCopies, readCopy, deleteCopies, markOf, seal, unseal, DAYS } from '../js/copies.js';
import { copyKeyFrom, backupKeyFrom } from '../js/backup.js';
import { kv, memoryKv } from '../js/kv.js';
import { fakeIdb } from './helpers/idb.mjs';
import { fakeGitHub } from './helpers/github.mjs';

const secret = (n) => new Uint8Array(32).fill(n), REPO = { owner: 'me', repo: 'app' };
/** A phone that copies itself: its things by key ({ k: value }; photos under "r:file-…"), and GitHub as it is now. */
function phone(gh, key, { where = 'Made-up phone', slot = 'u1:pass' } = {}) {
  const box = memoryKv(), place = copyPlace({ token: 't', repo: REPO, fetchFn: gh.fetch }), p = { box, place, slot, things: {}, head: { ids: ['p1'], note: 'made-up head' }, read: [] };
  p.items = async () => new Map(await Promise.all(Object.entries(p.things).map(async ([k, v]) => [k, { v: await markOf(v), big: k.startsWith('r:file-'), get: async () => { p.read.push(k); return v; } }])));
  p.copy = async (day = '2027-01-02', time = '10:00') => makeCopy({ place, key, box, slot, things: await p.items(), head: p.head, where, now: new Date(`${day}T${time}:00`) });
  p.find = (k = key) => findCopies(place, k);
  p.state = () => box.get(slot);
  return p;
}
const all = async (place, key, from, copy) => { const got = {}; await readCopy(place, key, from, copy, async (k, v) => { assert.ok(!(k in got), `${k} once`); got[k] = v; }); return got; };
const branch = (gh) => [...gh.refs.keys()].find((b) => b.startsWith('copy-'));

test('what is sent can be read by nobody: not who, not what, not in a name', async () => {
  const gh = fakeGitHub(), key = await copyKeyFrom(secret(1)), p = phone(gh, key); p.things = { 'p:ana': { name: 'Made-up Ana', m: { bust: 38 } }, 'r:file-1': { url: 'data:photo' }, 'r:c1': { body: { iv: 'aaa', ct: 'bbb' } } };
  const done = await p.copy(); assert.equal(done.sent, 3); assert.match(branch(gh), /^copy-[0-9a-f]{16}$/); const names = gh.paths(branch(gh)); assert.equal(names.length, 3, 'photos, the rest, the list'); assert.ok(names.every((n) => n === 'index' || /^[0-9a-f]{16}$/.test(n)));
  assert.ok(!/Ana|bust|photo|Made-up|head|phone|p:|r:/.test(gh.everything())); const c = gh.commits.get(gh.refs.get(branch(gh))); assert.deepEqual([c.parents, c.message], [[], 'copy [skip ci]']);
  // the key is its own: neither the backups' key nor another person's Face ID opens it, and it cannot be read out
  assert.equal(key.extractable, false); assert.deepEqual(await p.find(await copyKeyFrom(secret(2))), []); assert.notDeepEqual(await backupKeyFrom(secret(1)), secret(1));
  const sealed = await seal(key, 'a', { x: 1 }); assert.deepEqual(await unseal(key, 'a', sealed), { x: 1 }); await assert.rejects(unseal(key, 'b', sealed), 'a file under another name'); sealed[20] ^= 1; await assert.rejects(unseal(key, 'a', sealed));
});
test('only what changed is sent; with nothing changed, nothing; and few files, however often it runs', async () => {
  const gh = fakeGitHub(), key = await copyKeyFrom(secret(1)), p = phone(gh, key); for (let i = 0; i < 300; i++) p.things[`r:${i}`] = { body: 'x'.repeat(200), i }; await p.copy();
  gh.log.length = 0; assert.equal(await p.copy('2027-01-02', '10:10'), null); assert.ok(gh.log.every((l) => l.startsWith('GET'))); p.read.length = 0;
  p.things['r:7'] = { i: 'changed' }; assert.equal((await p.copy('2027-01-02', '10:20')).sent, 1); assert.deepEqual(p.read, ['r:7'], 'not the 299 others');
  p.head = { ids: ['p1'], note: 'another setting' }; assert.equal((await p.copy('2027-01-02', '10:30')).sent, 0, 'the head alone'); assert.equal(gh.paths(branch(gh)).length, 3);
  for (let n = 0; n < 60; n++) { p.things[`r:${n % 20}`] = { body: 'y'.repeat(300), n }; await p.copy('2027-01-02', '11:00'); } const s = await p.state(); assert.ok(s.packs.length <= 5, `${s.packs.length} packs`);
  const [from] = await p.find(); assert.deepEqual(await all(p.place, key, from, from.copies[0]), p.things, 'and the newest of each is what comes back');
});
test('kept: the newest, and one for each of the last seven days that had one; older ones are gone from the branch', async () => {
  const gh = fakeGitHub(), key = await copyKeyFrom(secret(1)), p = phone(gh, key); p.things = { 'p:a': { n: 0 }, 'p:same': { stays: true } };
  for (let d = 1; d <= 12; d++) { for (const time of ['09:00', '18:00']) { p.things['p:a'] = { n: d, time }; await p.copy(`2027-01-${String(d).padStart(2, '0')}`, time); } }
  const [from] = await p.find(); assert.equal(from.copies.length, 1 + DAYS); assert.deepEqual(from.copies.map((c) => c.day.slice(-2)), ['12', '11', '10', '09', '08', '07', '06', '05']); assert.equal(from.where, 'Made-up phone');
  for (const c of from.copies) assert.deepEqual(await all(p.place, key, from, c), { 'p:a': { n: Number(c.day.slice(-2)), time: '18:00' }, 'p:same': { stays: true } }, c.day);
  const before = gh.sweep(); assert.ok(before <= 12, `${before} files are all that is left once GitHub has cleared up`); assert.deepEqual((await copyState(p.box, p.slot)).branch, branch(gh)); assert.equal(await copyState(p.box, 'someone else'), null);
});
test('photos are in files of their own, in parts that GitHub takes, and go once; what a role may not have is left out', async () => {
  const gh = fakeGitHub(), key = await copyKeyFrom(secret(1)), p = phone(gh, key); for (let i = 0; i < 9; i++) p.things[`r:file-${i}`] = { url: String(i).repeat(900000) }; p.things['r:1'] = { small: true }; p.things['r:hidden'] = null;
  await p.copy(); let s = await p.state(); assert.deepEqual(s.packs.filter((x) => x.big).map((x) => Object.keys(x.has).length), [4, 4, 1]); assert.equal(s.packs.filter((x) => !x.big).length, 1); p.read.length = 0;
  p.things['r:file-new'] = { url: 'n'.repeat(900000) }; await p.copy('2027-01-02', '12:00'); assert.deepEqual(p.read.filter((k) => k.startsWith('r:file')), ['r:file-new', 'r:file-8'], 'the last small part joined it'); s = await p.state(); assert.equal(s.packs.filter((x) => x.big).length, 3);
  const [from] = await p.find(), got = await all(p.place, key, from, from.copies[0]); assert.equal(Object.keys(got).length, 11); assert.ok(!('r:hidden' in got)); p.read.length = 0; await p.copy('2027-01-02', '13:00'); assert.deepEqual(p.read, [], 'nor asked for again');
});
test('cut short, it goes on from there; changed or deleted by someone else, everything goes again', async () => {
  const gh = fakeGitHub(), key = await copyKeyFrom(secret(1)), p = phone(gh, key); for (let i = 0; i < 8; i++) p.things[`r:file-${i}`] = { url: String(i).repeat(1000000) };
  let n = 0; gh.before = (m, path) => (path === '/git/blobs' && ++n > 1 ? 403 : 0); await assert.rejects(p.copy(), /The backup on GitHub: sending it failed \(GitHub 403/); assert.equal(branch(gh), undefined); gh.before = null; p.read.length = 0;
  await p.copy(); assert.equal(p.read.length, 5, 'the three that were there are not sent again'); const [first] = await p.find(); assert.equal(Object.keys(await all(p.place, key, first, first.copies[0])).length, 8);
  // the branch moved, and the phone was closed before it knew
  p.things['r:a'] = { x: 1 }; gh.lost = (m, path) => path.startsWith('/git/refs/heads/'); await assert.rejects(p.copy('2027-01-02', '11:00'), /No connection: the backup waits/); gh.lost = null; p.read.length = 0; assert.equal(await p.copy('2027-01-02', '11:01'), null, 'it is there'); assert.deepEqual(p.read, []); assert.equal((await copyState(p.box, p.slot)).at, new Date('2027-01-02T11:00:00').toISOString());
  const b = branch(gh); gh.refs.delete(b); await p.copy('2027-01-02', '12:00'); assert.equal(branch(gh), b); assert.equal((await p.find())[0].copies.length, 1); gh.write('index', 'spoiled', b); assert.deepEqual(await p.find(), [], 'a list that does not open is nobody\'s'); await p.copy('2027-01-02', '12:10'); assert.equal((await p.find()).length, 1);
  // GitHub cleared away files that were in no branch for long: refused, and sent again at once
  p.things['r:b'] = { x: 2 }; gh.refs.delete(b); gh.sweep(); gh.refs.set(b, (await p.state()).commit); gh.before = (m, path) => { if (path === '/git/trees') { gh.before = null; return 422; } return 0; }; await p.copy('2027-01-03', '12:20').catch(() => {}); gh.before = null; await p.copy('2027-01-03', '12:30'); const [again] = await p.find(); assert.equal(Object.keys(await all(p.place, key, again, again.copies[0])).length, 10);
  gh.before = (m, path) => (path === '/git/trees' ? 422 : 0); p.things['r:c'] = { x: 3 }; await assert.rejects(p.copy('2027-01-03', '13:00'), /GitHub 422/, 'and not for ever');
});
test('several devices of one person, and another person\'s: each Face ID finds its own; a damaged part is said; all of one\'s own can be deleted', async () => {
  const gh = fakeGitHub(), mine = await copyKeyFrom(secret(1)), hers = await copyKeyFrom(secret(2)), a = phone(gh, mine, { where: 'Phone' }), b = phone(gh, mine, { where: 'Tablet' }), c = phone(gh, hers, { where: 'Her phone' });
  a.things = { 'p:a': 1 }; b.things = { 'p:b': 2 }; c.things = { 'p:c': 3 }; await a.copy('2027-01-01'); await b.copy('2027-01-02'); await c.copy('2027-01-03'); assert.deepEqual((await a.find()).map((x) => x.where), ['Tablet', 'Phone'], 'the newest first'); assert.deepEqual((await a.find(hers)).map((x) => x.where), ['Her phone']);
  const steps = [], [from] = await a.find(); await readCopy(a.place, mine, from, from.copies[0], async () => {}, (i, n) => steps.push(`${i}/${n}`)); assert.deepEqual(steps, ['1/1']);
  const pack = from.copies[0].packs[0]; await assert.rejects(readCopy(a.place, mine, { files: { [pack]: from.files.index } }, from.copies[0], async () => {}), /A part of this backup cannot be read/); gh.down = true; await assert.rejects(readCopy(a.place, mine, from, from.copies[0], async () => {}), /No connection/); await assert.rejects(a.find(), /No connection/); gh.down = false;
  gh.before = (m) => (m === 'DELETE' ? 500 : 0); await assert.rejects(deleteCopies(a.place, mine, a.box, a.slot), /deleting it failed \(GitHub 500\)/); gh.before = (m) => (m === 'DELETE' ? 422 : 0); await a.place.drop('copy-gone'); gh.before = null;
  assert.equal(await deleteCopies(a.place, mine, a.box, a.slot), 2); assert.equal(await copyState(a.box, a.slot), null); assert.deepEqual((await a.find(hers)).map((x) => x.where), ['Her phone']); assert.deepEqual([...gh.refs.keys()].filter((x) => x.startsWith('copy-')).length, 1);
});
test('what this device keeps of it lies in a store of its own in the browser', async () => {
  const box = kv('t', fakeIdb()); await box.put('a', { n: 1 }); assert.deepEqual(await box.get('a'), { n: 1 }); await box.drop('a'); assert.equal(await box.get('a'), undefined);
  const bad = kv('t', { open: () => { const r = { error: new Error('no storage') }; queueMicrotask(() => r.onerror()); return r; } }); await assert.rejects(bad.get('a'), /no storage/);
});
