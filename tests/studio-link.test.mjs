// The Studio between devices (story 11.0 G2, G5; specs studio-data, studio-roles): an owner's phone and a seamstress's
// tablet through a stand-in GitHub: joining, roles, sealed change files, edits on both offline, the finance scope kept from
// the seamstress, a lost device taken out, a list of devices someone else wrote, a backup on a new phone, files gone from
// GitHub, lost replies and refused writes. Made-up business and clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey, openJSON } from '../js/studio/store.js';
import { hlcClock, remote } from '../js/studio/sync.js';
import { wrapFor } from '../js/studio/roles.js';
import { newKeyPair } from '../js/studio.js';
import { backup, backupPair, readBackup, restoreInto } from '../js/studio/backup.js';
import * as K from '../js/studio/link.js';
import { fakeGitHub } from './helpers/github.mjs';

const repo = { owner: 'me', repo: 'app' }, made = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] });
const letIn = (own, device, role) => K.giveRole(own.rem, own.me, { device }, role, { admit: true });
/** A device as the app runs it (js/studio/session.js): its own keys until it is in, the Studio's after. */
async function device(name, gh, { appDev = null, now = () => Date.now() } = {}) {
  const box = K.memoryKv(), backend = memoryBackend(), pair = await newKeyPair(), clock = hlcClock(name, now);
  const d = { name, box, backend, appDev, me: { device: name, pair }, keys: await made(), clock, rem: remote({ token: 't', repo, fetchFn: gh.fetch }) };
  d.open = () => { d.store = openStore({ backend, keys: d.keys, user: name, device: name, clock }); };
  d.open();
  d.join = async (o = {}) => {
    const j = await K.join({ rem: d.rem, me: d.me, user: name, keys: d.keys, appDev, ...o });
    if (j.state === 'in') { d.retry = d.gen !== j.gen || d.role !== j.role; const first = !d.role; d.gen = j.gen; d.role = j.role; d.keys = await K.keepOld(j.keys, d.keys, { own: first }); d.open(); if (first || j.first) await d.store.resendAll(); }
    return j;
  };
  d.sync = (o = {}) => K.syncRound({ rem: d.rem, box, store: d.store, keys: d.keys, device: name, clock, retry: d.retry, ...o });
  return d;
}
const names = async (d, type = 'client') => (await d.store.list(type)).map((c) => c.name).sort();

test('two devices: the owner lets the tablet in as a seamstress; edits made offline on both meet, field by field; money stays sealed from her', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh);
  const c = await own.store.create('client', { name: 'Made-up Client', phone: '0917 000 0000', notes: 'a' });
  await own.store.create('payment', { order: 'ORD-1', amount: '9500.63' });
  assert.equal((await own.join({ make: false })).state, 'none', 'nothing is shared until the button is tapped');
  const j = await own.join(); assert.deepEqual([j.state, j.role, j.first], ['in', 'owner', true]);
  assert.deepEqual(await own.sync(), { sent: 2, received: 0, sealed: 0, unread: 0 });
  assert.ok(!gh.everything().includes('Made-up') && !gh.everything().includes('9500'), 'nothing in the clear on GitHub');
  // the tablet has its own records first; then it asks, and the owner lets it in as a seamstress
  await tab.store.create('client', { name: 'Made-up Walk-in' });
  assert.equal((await tab.join({ ask: false })).state, 'out'); assert.equal((await tab.join({ ask: 'given' })).state, 'out', 'no role was given beforehand');
  assert.equal((await tab.join()).state, 'asked'); const asked = gh.log.length;
  assert.equal((await tab.join()).state, 'asked'); assert.ok(gh.log.slice(asked).every((l) => l.startsWith('GET')), 'asking twice is one request');
  const file = gh.json(K.KEYS_PATH);
  assert.equal(await K.requestCode(file.requests.tablet), await K.safetyCode(tab.me.pair.publicRaw)); assert.match(await K.requestCode(file.requests.tablet), /^\d{3} \d{3}$/);
  await assert.rejects(K.giveRole(own.rem, own.me, { device: 'nobody' }, 'seamstress'), /has not asked/); await assert.rejects(letIn(own, 'nobody', 'seamstress'), /has not asked/);
  assert.throws(() => K.giveRole(own.rem, own.me, { device: 'tablet' }, 'queen'), /Not a role/);
  await letIn(own, 'tablet', 'seamstress');
  const t = await tab.join(); assert.deepEqual([t.state, t.role, !!t.keys.finance], ['in', 'seamstress', false], 'no money key for a seamstress');
  await tab.store.update((await tab.store.list('client'))[0].id, { notes: 'came in' });
  const r = await tab.sync();
  assert.deepEqual(r, { sent: 1, received: 1, sealed: 1, unread: 0 }, 'her walk-in goes, the client comes, the money file stays sealed');
  assert.deepEqual(await names(tab), ['Made-up Client', 'Made-up Walk-in']); assert.equal((await tab.store.list('payment')).length, 0);
  // both edit the same client offline: different fields both kept; the same field, the later wins
  await own.store.update(c.id, { phone: '0918 111 1111', notes: 'owner' });
  await new Promise((ok) => setTimeout(ok, 5));
  await tab.store.update(c.id, { notes: 'seamstress' });
  await own.sync(); await tab.sync(); await own.sync();
  for (const d of [own, tab]) { const x = await d.store.get(c.id); assert.deepEqual([x.phone, x.notes, x.name], ['0918 111 1111', 'seamstress', 'Made-up Client']); }
  await own.store.archive(c.id); await own.sync(); await tab.sync(); assert.equal((await tab.store.get(c.id)).archived, true);
  await tab.store.restore(c.id); await tab.sync(); await own.sync(); assert.equal((await own.store.get(c.id)).archived, false);
  // nothing new: one look at the branch, no more
  const before = gh.log.length; assert.deepEqual(await own.sync(), { sent: 0, received: 0, sealed: 0, unread: 0 }); await own.sync();
  assert.ok(gh.log.length - before <= 6, `${gh.log.length - before} requests`); gh.log.length = 0; await own.sync(); assert.equal(gh.log.length, 1);
});

test('a device whose clock is behind still writes after what it has seen', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), late = await device('tablet', gh, { now: () => 1000 });
  const c = await own.store.create('client', { name: 'Made-up Client', phone: '1' }); await own.join(); await own.sync();
  await late.join(); await letIn(own, 'tablet', 'designer'); await late.join(); await late.sync();
  await late.store.update(c.id, { phone: '2' }); await late.sync(); await own.sync();
  assert.equal((await own.store.get(c.id)).phone, '2');
});

test('a role given beforehand: no money role is let in by itself, a money role waits for the owner\'s tap', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh, { appDev: 'app-1' }), tab = await device('tablet', gh, { appDev: 'app-2' }), pc = await device('pc', gh, { appDev: 'app-3' });
  await own.store.create('payment', { amount: '100' }); let j = await own.join(); await own.sync();
  assert.equal(await K.welcome(own.rem, own.me, j.file), 0, 'nobody asks');
  assert.deepEqual(await K.deviceState(j.file, 'app-2'), { state: 'none', role: null }); assert.deepEqual(await K.deviceState(null, 'app-2'), { state: 'none', role: null });
  await K.giveRole(own.rem, own.me, { appDev: 'app-2' }, 'seamstress'); let f = (await K.giveRole(own.rem, own.me, { appDev: 'app-3' }, 'accounting')).file;
  assert.deepEqual(await K.deviceState(f, 'app-2'), { state: 'preset', role: 'seamstress' });
  assert.equal((await tab.join({ ask: 'given' })).state, 'asked', 'it asks by itself: it has a role waiting'); assert.equal((await pc.join({ ask: 'given' })).state, 'asked');
  j = await own.join(); assert.equal(await K.welcome(own.rem, own.me, j.file), 1);
  assert.deepEqual([(await tab.join()).role, (await pc.join()).state], ['seamstress', 'asked'], 'the money role is not given without the tap');
  f = gh.json(K.KEYS_PATH);
  const st = await K.deviceState(f, 'app-3'); assert.deepEqual([st.state, st.role, st.code], ['asking', 'accounting', await K.safetyCode(pc.me.pair.publicRaw)]);
  assert.equal((await K.deviceState(f, 'app-2')).state, 'in');
  await K.giveRole(own.rem, own.me, { appDev: 'app-3' }, 'accounting', { admit: true });
  assert.equal((await pc.join()).role, 'accounting'); await pc.sync(); assert.equal((await pc.store.list('payment'))[0].amount, '100');
  // the same approved device set up again asks again: only the owner's tap lets it in, in the place of the one before
  const anew = await device('tablet-2', gh, { appDev: 'app-2' }); assert.equal((await anew.join({ ask: 'given' })).state, 'asked');
  j = await own.join(); assert.equal(await K.welcome(own.rem, own.me, j.file), 0, 'a second one in that name waits');
  assert.deepEqual((({ state, role, device: d }) => [state, role, d])(await K.deviceState(j.file, 'app-2')), ['asking', 'seamstress', 'tablet-2']);
  await K.takeOut(own.rem, own.me, { device: 'tablet-2' }, { refuse: true }); assert.equal((await K.deviceState(gh.json(K.KEYS_PATH), 'app-2')).state, 'in', 'refused: the one that is in stays');
  await anew.join(); await K.giveRole(own.rem, own.me, { appDev: 'app-2' }, 'seamstress', { admit: true });
  assert.equal((await anew.join()).role, 'seamstress'); assert.equal((await tab.join({ ask: false })).state, 'out');
});

test('a lost phone, or a role without money again: the Studio gets new keys, and every device still in reads old and new', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), lost = await device('lost', gh), acc = await device('pc', gh);
  await own.join(); await own.store.create('client', { name: 'Before' }); await own.store.create('payment', { amount: '100' }); await own.sync();
  for (const d of [lost, acc]) { await d.join(); await letIn(own, d.name, 'accounting'); await d.join(); await d.sync(); }
  await lost.store.create('client', { name: 'From the lost one' }); await lost.sync();
  const gen = own.gen; await K.takeOut(own.rem, own.me, { device: 'lost' });
  assert.equal((await lost.join({ ask: false })).state, 'out'); await own.join(); assert.equal(own.gen, gen + 1);
  await own.sync(); await own.store.create('client', { name: 'After' }); await own.sync();
  await acc.join(); await acc.sync(); assert.deepEqual(await names(acc), ['After', 'Before', 'From the lost one']); assert.equal((await acc.store.list('payment')).length, 1);
  const files = gh.paths().filter((p) => p.startsWith('ops/phone/')), last = gh.text(files.at(-1));
  await assert.rejects(K.openChanges(lost.keys, last), 'the lost phone\'s keys do not open what came after');
  // a device that joins now reads everything, older files too, and its own records from before
  const late = await device('late', gh); await late.store.create('client', { name: 'Its own' }); await late.join(); await letIn(own, 'late', 'designer');
  await late.join(); await late.sync(); assert.deepEqual(await names(late), ['After', 'Before', 'From the lost one', 'Its own']);
  // the accountant becomes an assistant: new keys again, and none for money, not even the older ones
  await K.giveRole(own.rem, own.me, { device: 'pc' }, 'assistant'); await acc.join(); assert.equal(acc.gen, gen + 2);
  assert.ok(!acc.keys.finance && acc.keys.old.every((k) => !k.finance || k.own), 'only its own, from before it joined'); assert.equal((await acc.store.list('payment')).length, 0);
  // the only owner stays; a second owner can take the first one out
  await own.join(); await assert.rejects(K.takeOut(own.rem, own.me, { device: 'phone' }), /only owner/); await assert.rejects(K.giveRole(own.rem, own.me, { device: 'phone' }, 'designer'), /only owner/);
  await assert.rejects(K.giveRole(late.rem, late.me, { device: 'pc' }, 'owner'), /Only the Studio's owner/);
  await K.giveRole(own.rem, own.me, { device: 'late' }, 'owner'); await late.join(); await K.giveRole(late.rem, late.me, { device: 'phone' }, 'designer');
  assert.equal((await own.join()).role, 'designer'); await own.sync(); assert.equal((await names(own)).length, 4);
  // refusing one that asks, and forgetting a role given beforehand, make no new keys
  const g = gh.json(K.KEYS_PATH).gen; const no = await device('stranger', gh, { appDev: 'app-7' }); await no.join();
  await K.takeOut(late.rem, late.me, { device: 'stranger' }, { refuse: true }); assert.equal((await no.join({ ask: false })).state, 'out');
  await K.giveRole(late.rem, late.me, { appDev: 'app-8' }, 'designer'); await K.takeOut(late.rem, late.me, { appDev: 'app-8' }); await K.takeOut(late.rem, late.me, { appDev: 'nobody' });
  assert.equal(gh.json(K.KEYS_PATH).gen, g); assert.deepEqual(gh.json(K.KEYS_PATH).presets, {});
});

test('the owner\'s backup on a new phone makes it the owner again, whatever happened to the Studio\'s keys since', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), lost = await device('tablet', gh);
  await own.store.create('client', { name: 'Made-up Client' }); await own.join(); await own.sync();
  const save = async (d) => { const back = await backupPair(); await K.addBackup(d.rem, d.me, back); return backup(d.store, d.keys, 'correct horse battery', { back: { ...back, root: d.me.root }, argon2: { m: 64, t: 1, p: 1 } }); }; // light settings, for the test
  const text = await save(own); assert.equal(Object.keys(own.me.good.backups).length, 1);
  // after that: another device in and taken out again (new keys), and more work
  await lost.join(); await letIn(own, 'tablet', 'owner'); await lost.join(); const theirs = await save(lost);
  await K.takeOut(own.rem, own.me, { device: 'tablet' }); await own.join(); await own.store.create('client', { name: 'After the backup' }); await own.sync();
  assert.equal(Object.keys(gh.json(K.KEYS_PATH).backups).length, 1, 'the backup made on the lost tablet opens nothing new');
  /** A new phone, with the backup restored as the app does it (js/studio/devices-ui.js). */
  const restored = async (name, file) => {
    const d = await device(name, gh), got = await readBackup(file, 'correct horse battery');
    d.keys = await K.keepOld(got.keys, d.keys, { own: true }); d.open(); d.got = await restoreInto(d.store, got); d.back = got.back; return d;
  };
  const next = await restored('new', text); assert.deepEqual(next.got, { restored: 1, unread: 0 });
  const j = await next.join({ back: next.back }); assert.deepEqual([j.state, j.role, j.first], ['in', 'owner', true]);
  await next.sync(); assert.deepEqual(await names(next), ['After the backup', 'Made-up Client'], 'what came after the backup too');
  await K.takeOut(next.rem, next.me, { device: 'phone' }); assert.equal((await own.join({ ask: false })).state, 'out', 'and it can take the lost phone out');
  assert.equal((await (await restored('thief', theirs)).join({ back: (await readBackup(theirs, 'correct horse battery')).back })).state, 'asked', 'the lost one\'s backup makes nobody the owner');
  assert.deepEqual(gh.json(K.KEYS_PATH).backups, {}, 'nor does one made on the phone taken out just now: the owner saves a new one');
  // the newest ten are kept; one without a key pair (from before 1.54, or saved without the internet) only asks
  let first = null; for (let i = 0; i < 11; i++) { const b = await backupPair(); first ??= b.id; await K.addBackup(next.rem, next.me, b); }
  const f = gh.json(K.KEYS_PATH); assert.deepEqual([Object.keys(f.backups).length, first in f.backups, first in f.studio, first in f.owner], [10, false, false, false]);
  const plain = await restored('plain', await backup(next.store, next.keys, 'correct horse battery', { argon2: { m: 64, t: 1, p: 1 } })); assert.equal(plain.back, null); assert.equal((await plain.join({ back: null })).state, 'asked');
  // a device whose key pair was lost asks again rather than stopping there
  await letIn(next, 'plain', 'designer'); plain.me = { device: 'plain', pair: await newKeyPair() }; assert.equal((await plain.join()).state, 'asked');
  await letIn(next, 'plain', 'designer'); assert.equal((await plain.join()).role, 'designer');
});

test('every device has the token, so only what the owner signed counts: a list someone else wrote gives nothing, and the owner puts it right', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh), pc = await device('pc', gh); await own.join();
  for (const [d, r] of [[tab, 'seamstress'], [pc, 'accounting']]) { await d.join(); await letIn(own, d.name, r); await d.join(); }
  const good = gh.text(K.KEYS_PATH), write = (change) => { const f = JSON.parse(good); change(f); gh.write(K.KEYS_PATH, JSON.stringify(f)); };
  const spoiled = /not as its owner wrote it.*The owner's next sync puts it right/;
  const other = await made(), sealedTo = async (d) => (await wrapFor({}, { ...other, owner: null }, { device: d.name, publicRaw: d.me.pair.publicRaw, user: 'x', role: 'accounting' }));
  for (const [what, change] of [
    ['a role in the list only', (f) => { f.devices.tablet.role = 'owner'; }],
    ['a role in the signed text', (f) => { f.word = f.word.replace('"role":"seamstress"', '"role":"owner"'); }],
    ['a key taken away', (f) => { delete f.studio.pc; }], ['the older keys', (f) => { f.old = [{}]; }], ['no signature', (f) => { delete f.word; }], ['a signature that is not one', (f) => { f.sig = 'x'; }], ['nothing at all', (f) => { for (const k of Object.keys(f)) delete f[k]; }],
  ]) {
    write(change);
    if (what === 'a role in the list only') { assert.equal((await tab.join()).role, 'seamstress', `${what}: the signed one counts`); continue; }
    await assert.rejects(tab.join(), spoiled, what); await assert.rejects(K.giveRole(own.rem, own.me, { device: 'pc' }, 'accounting'), spoiled, what);
    const j = await own.join(); assert.deepEqual([j.state, j.role], ['in', 'owner'], what); assert.equal((await tab.join()).role, 'seamstress', `${what}: put right`);
  }
  const theirs = await sealedTo(pc); write((f) => { Object.assign(f.studio, theirs.studio); Object.assign(f.finance, theirs.finance); }); // keys of their own, sealed to the accountant, to read what comes next
  await assert.rejects(pc.join(), spoiled); await own.join(); await pc.join();
  gh.write(K.KEYS_PATH, 'not JSON'); await assert.rejects(tab.join(), spoiled); await own.join(); assert.equal((await tab.join()).role, 'seamstress');
  // an older list put back (the tablet was the accountant's once): refused by those who saw the newer, and put right
  await K.giveRole(own.rem, own.me, { device: 'tablet' }, 'designer'); await tab.join(); gh.write(K.KEYS_PATH, good);
  await assert.rejects(tab.join(), /try again/); const j = await own.join(); assert.equal(j.role, 'owner'); assert.equal((await tab.join()).role, 'designer');
  // requests made meanwhile are kept when the list is put right
  const late = await device('late', gh); await late.join(); { const f = gh.json(K.KEYS_PATH); delete f.word; gh.write(K.KEYS_PATH, JSON.stringify(f)); } await own.join(); assert.deepEqual(Object.keys(gh.json(K.KEYS_PATH).requests), ['late']);
  await assert.rejects(K.ownerFile(tab.rem, tab.me), /Only the Studio's owner/); assert.equal((await K.ownerFile(own.rem, own.me)).devices.tablet.role, 'designer');
  // a phone taken out does not put its own older list back
  await letIn(own, 'late', 'owner'); await late.join(); await K.takeOut(late.rem, late.me, { device: 'phone' }); assert.equal((await own.join({ ask: false })).state, 'out'); assert.equal(own.me.good, null);
  { const f = gh.json(K.KEYS_PATH); delete f.word; gh.write(K.KEYS_PATH, JSON.stringify(f)); } await assert.rejects(own.join({ ask: false }), spoiled); await late.join(); assert.deepEqual(Object.keys(gh.json(K.KEYS_PATH).devices).sort(), ['late', 'pc', 'tablet']);
  assert.equal((await tab.join()).role, 'designer', 'the new owner key is signed with the one before, so the others follow'); assert.equal((await pc.join()).role, 'accounting');
});

test('the files are gone from GitHub: the owner\'s Sync now puts them back, and each device sends what it has again', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh); await own.join(); await tab.join(); await letIn(own, 'tablet', 'designer'); await tab.join();
  await own.store.create('client', { name: 'By the owner' }); await tab.store.create('client', { name: 'By the designer' }); await own.sync(); await tab.sync(); await own.sync();
  gh.refs.delete('studio-data');
  assert.equal((await tab.join({ make: false })).state, 'none'); assert.equal((await own.join({ make: false })).state, 'none', 'not by itself: the owner may have deleted them');
  const j = await own.join(); assert.deepEqual([j.state, j.role, j.first, Object.keys(j.file.devices).length], ['in', 'owner', true, 2]);
  assert.equal((await tab.join({ make: false })).role, 'designer', 'the others are still in'); assert.equal((await own.sync()).sent, 2); assert.equal((await tab.sync()).sent, 2);
  const late = await device('late', gh); await late.join(); await letIn(own, 'late', 'designer'); await late.join(); await late.sync(); assert.deepEqual(await names(late), ['By the designer', 'By the owner']);
  assert.equal((await own.sync()).sent, 0, 'once is enough');
});

test('a device whose records only another one still has: they stay on GitHub when that one\'s small files are made one', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh); await own.join(); await tab.join(); await letIn(own, 'tablet', 'owner'); await tab.join();
  await own.store.create('client', { name: 'By the lost phone' }); await own.sync(); await tab.sync();
  gh.refs.delete('studio-data'); await tab.join(); assert.equal((await tab.sync({ tidyAt: 3 })).sent, 1, 'the lost phone\'s client, sent by the tablet');
  for (let i = 0; i < 4; i++) { await tab.store.create('client', { name: `More ${i}` }); await tab.sync({ tidyAt: 3 }); }
  assert.ok(gh.paths().filter((p) => p.startsWith('ops/tablet/')).length <= 3, 'made one');
  const late = await device('late', gh); await late.join(); await letIn(tab, 'late', 'designer'); await late.join(); await late.sync(); assert.deepEqual(await names(late), ['By the lost phone', 'More 0', 'More 1', 'More 2', 'More 3']);
});

test('the Studio started again on GitHub by another device: nobody\'s is lost, and the people choose', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh); await own.join(); await tab.join(); await letIn(own, 'tablet', 'designer'); await tab.join();
  gh.refs.delete('studio-data'); const next = await device('new', gh); assert.equal((await next.join()).role, 'owner', 'the first to share it');
  for (const d of [own, tab]) await assert.rejects(d.join(), (e) => e.stranger && /started again by another device/.test(e.message));
  // the tablet's owner says so: it asks the new one, as a new device
  tab.me = { device: 'tablet', pair: tab.me.pair }; assert.equal((await tab.join()).state, 'asked');
  // or the first owner puts its own back
  assert.equal((await own.join({ force: true })).role, 'owner'); assert.deepEqual(Object.keys(gh.json(K.KEYS_PATH).devices), ['phone', 'tablet']);
  for (const d of [next, tab]) await assert.rejects(d.join(), (e) => e.stranger);
  tab.me = { device: 'tablet', pair: tab.me.pair }; assert.equal((await tab.join()).role, 'designer', 'and the tablet is in it again');
});

test('a Studio from before 1.54: the owner\'s first sync signs its list, for every owner\'s device; nobody joins twice', async () => {
  const gh = fakeGitHub(), own = await device('0a1b2c3d', gh, { appDev: 'app-1' }), two = await device('4e5f6a7b', gh, { appDev: 'app-2' }), tab = await device('tablet', gh, { appDev: 'app-3' }), keys = own.keys;
  let f = { v: 1 }; for (const [d, role] of [[own, 'owner'], [two, 'owner'], [tab, 'seamstress']]) f = await wrapFor(f, { ...keys, owner: own.keys.owner }, { device: d.name, publicRaw: d.me.pair.publicRaw, user: d.name, role: role === 'owner' ? 'accounting' : role });
  for (const d of ['0a1b2c3d', '4e5f6a7b']) f.devices[d].role = 'owner'; // as 1.53 wrote it: no owner key, no signature
  delete f.owner; gh.write('README.md', 'x', 'main'); gh.refs.set('studio-data', gh.refs.get('main')); gh.write(K.KEYS_PATH, JSON.stringify(f));
  assert.equal((await tab.join()).role, 'seamstress', 'the others go on as before'); await assert.rejects(K.ownerFile(own.rem, own.me), /Only the Studio's owner/);
  gh.before = (m) => (m === 'PUT' ? 500 : 0); await assert.rejects(own.join(), /GitHub 500/); gh.before = null;
  const j = await own.join(); assert.deepEqual([j.role, j.first, j.file.devices['0a1b2c3d'].appDev], ['owner', false, 'app-1']); assert.ok(gh.json(K.KEYS_PATH).word);
  assert.equal((await two.join()).role, 'owner'); await K.giveRole(two.rem, two.me, { device: 'tablet' }, 'assistant'); assert.equal((await tab.join()).role, 'assistant'); assert.equal(gh.json(K.KEYS_PATH).devices['4e5f6a7b'].appDev, 'app-2');
  const n = gh.log.length; await own.join(); await two.join(); assert.ok(gh.log.slice(n).every((l) => l.startsWith('GET')), 'signed once');
});

test('the owner\'s iPhone that lost its key before the list was ever signed is the owner again by itself, with all it has; nobody else gets in that way', async () => {
  const gh = fakeGitHub(), own = await device('0c1d2e3f', gh, { appDev: 'app-1' }), tab = await device('tablet', gh, { appDev: 'app-2' });
  await own.store.create('client', { name: 'Made-up Client' }); await own.store.create('payment', { amount: '5' }); await own.join(); await own.sync(); await tab.join();
  const f = gh.json(K.KEYS_PATH), { studio, finance, devices, requests } = f, old = { v: 1, studio, finance, devices: { ...devices, other: { ...devices['0c1d2e3f'], user: 'x' } }, requests }; // as 1.53 wrote it: not signed
  const lost = (d) => { d.me = { device: d.name, pair: null }; return newKeyPair().then((p) => { d.me.pair = p; }); }, back = (d, o = {}) => d.join({ ask: 'given', make: false, owner: true, ...o });
  gh.write(K.KEYS_PATH, JSON.stringify(old)); await lost(own); tab.me = { device: 'tablet', pair: tab.me.pair }; // neither has seen a signed list
  assert.equal((await own.join()).state, 'asked', 'what 1.54.0 did: it asked itself'); assert.equal(gh.json(K.KEYS_PATH).requests['0c1d2e3f'].user, '0c1d2e3f');
  // not this way: a phone that was not the owner's, one the list does not name so, one whose changes there it cannot open, one that wrote none
  const stranger = await device('0c1d2e3f', gh), third = await device('other', gh);
  assert.equal((await back(own, { owner: false })).state, 'asked'); assert.equal((await back(tab)).state, 'asked'); assert.equal((await back(stranger)).state, 'out'); assert.equal((await back(third)).state, 'out');
  const j = await back(own); assert.deepEqual([j.state, j.role, j.first, j.user], ['in', 'owner', true, '0c1d2e3f']);
  const now = gh.json(K.KEYS_PATH); assert.ok(now.word && now.sig); assert.deepEqual([Object.keys(now.devices), Object.keys(now.requests)], [['0c1d2e3f'], ['tablet']], 'signed; the others ask');
  assert.equal(now.devices['0c1d2e3f'].appDev, 'app-1'); assert.equal((await own.sync()).sent, 2, 'everything goes again');
  await letIn(own, 'tablet', 'accounting'); await tab.join(); await tab.sync(); assert.deepEqual([await names(tab), (await tab.store.list('payment')).map((p) => p.amount)], [['Made-up Client'], ['5']]);
  await lost(own); assert.equal((await back(own)).state, 'out', 'once the list is signed, only a backup brings the owner back');
  assert.deepEqual((await K.signedFile(tab.rem, tab.me)).devices, gh.json(K.KEYS_PATH).devices, 'a member reads the list');
  const st = await K.deviceState(await K.signedFile(tab.rem, tab.me), 'app-2'); assert.deepEqual([st.state, st.role, st.code], ['in', 'accounting', await K.safetyCode(tab.me.pair.publicRaw)]);
});

test('two devices changing the keys file at once: both changes are kept; it gives up plainly when that goes on', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), a = await device('a', gh), b = await device('b', gh); await own.join();
  let raced = 0;
  gh.before = (m, p) => { if (p.startsWith('/contents/keys.json') && !raced++) { const f = gh.json(K.KEYS_PATH); f.requests = { ...f.requests, other: { pub: 'x', at: 'now' } }; gh.write(K.KEYS_PATH, JSON.stringify(f)); } return 0; };
  await a.join(); assert.deepEqual(Object.keys(gh.json(K.KEYS_PATH).requests), ['other', 'a']);
  gh.before = (m, p) => (p.startsWith('/contents/keys.json') ? 409 : 0); await assert.rejects(b.join(), /Another device was changing the Studio's devices: try again/);
  gh.before = () => 500; await assert.rejects(b.join(), /saving keys\.json failed \(GitHub 500\)/);
  const none = fakeGitHub(), lone = await device('x', none); await assert.rejects(K.giveRole(lone.rem, lone.me, { device: 'y' }, 'designer'), /has not synced yet/);
});

test('a reply lost on the way, a sync cut short, a number used by another tab: nothing is lost and nothing gets stuck', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh); await own.join(); await tab.join(); await letIn(own, 'tablet', 'owner'); await tab.join();
  await own.store.create('client', { name: 'One' });
  gh.lost = (m, p) => { gh.lost = null; return p.startsWith('/contents/ops/'); }; // GitHub has it; the phone never hears so
  await assert.rejects(own.sync(), /needs the internet/); assert.equal(await own.store.waiting(), 1);
  assert.equal((await own.sync()).sent, 1); assert.deepEqual(gh.paths().filter((p) => p.startsWith('ops')), ['ops/phone/00000001.json', 'ops/phone/00000002.json']);
  await tab.sync(); assert.deepEqual(await names(tab), ['One'], 'the same change twice is one client');
  gh.write('ops/phone/00000003.json', gh.text('ops/phone/00000002.json')); await own.box.put('head', null); // another tab wrote number 3 since the list was read
  const list = own.rem.list; own.rem.list = async (h) => (await list(h)).filter((f) => f.seq < 3);
  await own.store.create('client', { name: 'Two' }); await own.store.create('payment', { amount: '5' }); assert.equal((await own.sync()).sent, 2); own.rem.list = list;
  assert.deepEqual(gh.paths().filter((p) => p.startsWith('ops/phone')).length, 5);
  gh.before = (m, p) => (p.startsWith('/contents/ops') ? 422 : 0); await own.store.create('client', { name: 'Three' }); await assert.rejects(own.sync(), /GitHub 422/); gh.before = null; await own.sync();
  // the tablet stops in the middle of reading: it goes on from there
  for (let i = 0; i < 9; i++) { await own.store.create('client', { name: `More ${i}` }); await own.sync(); }
  const read = tab.rem.read; let n = 0; tab.rem.read = async (f) => { if (++n > 8) throw new Error('cut'); return read(f); };
  await assert.rejects(tab.sync(), /cut/); assert.ok((await names(tab)).length > 1); tab.rem.read = read;
  await tab.sync(); assert.equal((await names(tab)).length, 12);
});

test('a file that cannot be read is noted, does not hold up the rest, and is tried again when that can help', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh), tab = await device('tablet', gh); await own.join(); await tab.join(); await letIn(own, 'tablet', 'designer'); await tab.join();
  await own.store.create('client', { name: 'One' }); await own.store.create('payment', { amount: '5' }); await own.sync();
  gh.write('ops/other/00000001.json', await K.sealChanges(await newScopeKey(), 'studio', [{ kind: 'set', id: 'x', type: 'client', fields: { name: 'X' }, hlc: '1' }]));
  gh.write('ops/other/00000002.json', await K.sealChanges(own.keys.studio, 'studio', [{ kind: 'set', id: 'n', type: 'hologram', fields: { a: 1 }, hlc: '000000000001000-000000-other' }, { kind: 'set', id: 'y', type: 'client', fields: { name: 'Y' }, hlc: '000000000001000-000001-other' }]));
  gh.write('ops/other/00000003.json', 'not a change file');
  assert.deepEqual(await tab.sync(), { sent: 0, received: 2, sealed: 1, unread: 3 }); assert.deepEqual(await names(tab), ['One', 'Y']);
  assert.deepEqual(await tab.box.get('unread'), { 'phone/2': 'scope', 'other/1': 'sealed', 'other/2': 'newer', 'other/3': 'sealed' });
  gh.log.length = 0; assert.equal((await tab.sync({ retry: false })).unread, 3); assert.equal(gh.log.length, 1, 'not tried on every sync');
  gh.log.length = 0; await tab.sync({ retry: false, manual: true }); assert.equal(gh.log.filter((l) => l.includes('/git/blobs/')).length, 3, 'Sync now tries them, but not the money file');
  // it becomes the accountant's: the money file opens
  await K.giveRole(own.rem, own.me, { device: 'tablet' }, 'accounting'); await tab.join(); assert.ok(tab.retry); const r = await tab.sync(); assert.equal(r.sealed, 0); assert.equal((await tab.store.list('payment')).length, 1);
});

test('years of small change files become one, photos stay in their own; a new device reads few files', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh); await own.join();
  const pic = `data:image/jpeg;base64,${'A'.repeat(60000)}`, d = await own.store.create('design', { name: 'Gown', photo: pic }); await own.sync();
  await own.store.create('payment', { amount: '1' });
  for (let i = 0; i < 6; i++) { await own.store.create('client', { name: `Client ${i}` }); await own.sync({ tidyAt: 6 }); }
  await own.store.update(d.id, { notes: 'silk' }); await own.sync({ tidyAt: 6 });
  const left = gh.paths().filter((p) => p.startsWith('ops')); assert.ok(left.length <= 5, left.join(' ')); // the photo's, one per scope, and the two written since
  const tab = await device('tablet', gh); await tab.join(); await letIn(own, 'tablet', 'owner'); await tab.join(); await tab.sync();
  const got = (await tab.store.list('design'))[0]; assert.deepEqual([got.photo, got.notes], [pic, 'silk']); assert.equal((await names(tab)).length, 6); assert.equal((await tab.store.list('payment')).length, 1);
  // another device writes at that very moment: this device's files stay as they are, and nothing is lost
  await own.store.create('client', { name: 'Seven' }); gh.before = (m, p) => (p.startsWith('/git/refs/heads/') ? 422 : 0); await own.sync({ tidyAt: 1 }); gh.before = null;
  await own.store.create('client', { name: 'Eight' }); await own.sync({ tidyAt: 1 }); await tab.sync(); assert.equal((await names(tab)).length, 8);
  // changes too large for one file are split
  for (let i = 0; i < 4; i++) await own.store.create('material', { name: `M${i}`, unit: 'yd', a: 'x'.repeat(40000), b: 'y'.repeat(40000) });
  assert.ok((await own.sync()).sent === 4); await tab.sync(); assert.equal((await names(tab, 'material')).length, 4);
});

test('older keys: the ones in use are not kept twice, a device\'s own from before it joined stay, the Studio\'s money keys do not', async () => {
  const [a, b, c] = [await made(), await made(), await made()];
  const k = await K.keepOld({ ...a, old: [{ studio: b.studio, finance: b.finance }] }, { ...a, old: [{ studio: b.studio }] }); assert.equal(k.old.length, 1);
  const joined = await K.keepOld({ studio: a.studio }, { ...c }, { own: true }); assert.deepEqual(joined.old.map((o) => [!!o.studio, !!o.finance, o.own]), [[true, true, true]], 'its own records from before stay readable here');
  const demoted = await K.keepOld({ studio: a.studio }, { ...b, old: joined.old }); assert.deepEqual(demoted.old.map((o) => [!!o.studio, !!o.finance]), [[true, false], [true, true]]);
  const sealed = JSON.parse(await K.sealChanges(b.finance, 'finance', [1])); await assert.rejects(openJSON(b.finance, 'another use', sealed), 'sealed for one use only');
  assert.equal(await K.openChanges({ studio: a.studio }, await K.sealChanges(b.finance, 'finance', [1])), null);
});

test('the key-value store in IndexedDB', async () => {
  const rows = new Map(), idb = { open: () => { const r = { result: null, error: null }; queueMicrotask(() => {
    const made2 = !r.result; r.result = { createObjectStore() {}, close() {}, transaction() { const t = { error: null, objectStore: () => ({ get: (k) => { const q = {}; queueMicrotask(() => { q.result = rows.get(k); t.oncomplete(); }); return q; }, put: (v, k) => { rows.set(k, v); queueMicrotask(() => t.oncomplete()); return {}; } }) }; return t; } };
    if (made2) r.onupgradeneeded(); r.onsuccess(); }); return r; } };
  const box = K.kv('t', idb); await box.put('a', 1); assert.equal(await box.get('a'), 1);
  const bad = K.kv('t', { open: () => { const r = { error: new Error('no storage') }; queueMicrotask(() => r.onerror()); return r; } }); await assert.rejects(bad.get('a'), /no storage/);
});

test('an order keeps no money: a price from before 1.50 moves to the money scope; without that key it stays for the owner', async () => {
  const { readAll, movePrices } = await import('../js/studio/records.js');
  const keys = await made(), backend = memoryBackend(), st = openStore({ backend, keys });
  const o = await st.create('order', { number: 'ORD-1', price: '100', schedule: [{ share: '100' }] });
  const seam = openStore({ backend, keys: { studio: keys.studio } }), hers = await readAll(seam);
  assert.deepEqual([hers.orders()[0].price, hers.orders()[0].schedule], [null, null], 'a seamstress sees no price'); assert.equal(await movePrices(seam, hers), 0);
  assert.equal((await seam.get(o.id)).price, '100', 'left for the owner to move');
  assert.equal((await readAll(st)).orders()[0].price, '100'); assert.equal(await movePrices(st, await readAll(st)), 1);
  assert.equal((await st.get(o.id)).price, null, 'moved out of the order'); assert.equal((await readAll(st)).orders()[0].price, '100', 'and found again in the money scope');
});
