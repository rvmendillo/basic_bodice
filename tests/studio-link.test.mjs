// The Studio between devices (story 11.0 G2, G5, G6; spec studio-data, studio-roles): an owner's phone and a seamstress's
// tablet through a fake GitHub — joining, roles, sealed change files, edits on both offline, the finance scope kept from
// the seamstress, a lost device taken out, and the passphrase backup. Made-up business and clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { hlcClock } from '../js/studio/sync.js';
import { deviceKeys } from '../js/studio/roles.js';
import * as K from '../js/studio/link.js';

function fakeGitHub() {
  const g = { files: {}, refs: { main: 'a'.repeat(40) }, n: 0 };
  g.fetch = async (url, init = {}) => {
    const u = new URL(url), path = u.pathname.replace('/repos/me/app', ''), m = init.method ?? 'GET';
    const res = (status, body = {}) => ({ ok: status < 300, status, json: async () => body });
    if (path === '') return res(200, { default_branch: 'main' });
    if (path.startsWith('/git/ref/heads/')) { const b = decodeURIComponent(path.slice(15)); return g.refs[b] ? res(200, { object: { sha: g.refs[b] } }) : res(404); }
    if (path === '/git/refs') { const b = JSON.parse(init.body); g.refs[b.ref.slice(11)] = b.sha; return res(201); }
    if (path.startsWith('/git/blobs/')) { const f = Object.values(g.files).find((x) => x.sha === path.slice(11)); return res(200, { content: f.content }); }
    const file = path.slice(10);
    if (m === 'PUT') {
      const b = JSON.parse(init.body), cur = g.files[file];
      if (cur && cur.sha !== b.sha) return res(409);
      g.files[file] = { sha: `s${++g.n}`, content: b.content }; return res(201);
    }
    if (g.files[file]) return res(200, { sha: g.files[file].sha, content: g.files[file].content });
    const kids = Object.keys(g.files).filter((f) => f.startsWith(`${file}/`)).map((f) => f.slice(file.length + 1));
    if (!kids.length) return res(404);
    const names = [...new Set(kids.map((k) => k.split('/')[0]))];
    return res(200, names.map((x) => (kids.includes(x) ? { name: x, type: 'file', sha: g.files[`${file}/${x}`].sha } : { name: x, type: 'dir' })));
  };
  return g;
}
const repo = { owner: 'me', repo: 'app' };

async function device(name, gh, keys) {
  const box = K.memoryKv(), backend = memoryBackend(), pair = await deviceKeys(), d = { name, box, backend, pair, keys, rem: K.remote({ token: 't', repo, fetchFn: gh.fetch }) };
  d.open = () => { d.store = openStore({ backend, keys: d.keys, user: name, device: name, clock: hlcClock(name), onWrite: (c) => K.queue(box, d.keys, c.type === 'payment' || c.type === 'quotation' ? 'finance' : 'studio', c) }); };
  d.open();
  d.sync = () => K.syncRound({ rem: d.rem, box, store: d.store, keys: d.keys, device: name });
  return d;
}

test('two devices: the owner lets the tablet in as a seamstress; edits made offline on both meet, field by field; money stays sealed from her', async () => {
  const gh = fakeGitHub(), own = await device('phone', gh, { studio: await newScopeKey(), finance: await newScopeKey() });
  const tab = await device('tablet', gh, { studio: await newScopeKey(), finance: await newScopeKey() });
  const c = await own.store.create('client', { name: 'Made-up Client', phone: '0917 000 0000', notes: 'a' });
  await own.store.create('payment', { order: 'ORD-1', amount: '9500.63' });
  assert.equal(await K.waiting(own.box), 2, 'two changes wait, sealed');
  assert.ok(!JSON.stringify(await own.box.get('outbox')).includes('Made-up'), 'the outbox holds nothing in the clear');
  assert.equal((await K.join({ rem: own.rem, device: 'phone', pair: own.pair, user: 'boss', keys: own.keys })).state, 'owner');
  assert.deepEqual(await own.sync(), { sent: 2, received: 0, skipped: 0 });
  assert.ok(Object.keys(gh.files).every((f) => !atob(gh.files[f].content).includes('Made-up')), 'nothing in the clear on GitHub');
  // the tablet: its own records first, then it asks; the owner lets it in as a seamstress
  await tab.store.create('client', { name: 'Made-up Walk-in' });
  assert.equal((await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys })).state, 'asked');
  assert.equal((await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys })).state, 'asked', 'asking twice is one request');
  const who = await K.members(own.rem);
  assert.deepEqual(Object.keys(who.requests), ['tablet']); assert.equal(who.requests.tablet.user, 'ana');
  await assert.rejects(K.admit(own.rem, own.keys, 'nobody', 'seamstress'), /has not asked/);
  await assert.rejects(K.admit(own.rem, own.keys, 'tablet', 'queen'), /Not a role/);
  await K.admit(own.rem, own.keys, 'tablet', 'seamstress');
  const j = await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys });
  assert.equal(j.state, 'member'); assert.equal(j.role, 'seamstress'); assert.ok(!j.keys.finance, 'no finance key for a seamstress');
  assert.equal(await K.rekey(tab.backend, tab.keys, j.keys), 1, 'her own record, re-sealed with the Studio\'s key');
  tab.keys = j.keys; tab.open();
  await tab.box.put('outbox', []); // her walk-in goes again under the Studio's key
  await tab.store.update((await tab.store.list('client'))[0].id, { notes: 'came in' });
  const r = await tab.sync();
  assert.equal(r.sent, 1); assert.equal(r.received, 1, 'the client'); assert.equal(r.skipped, 1, 'the payment file stays sealed from her');
  assert.equal((await tab.store.list('client')).length, 2);
  await assert.rejects(tab.store.list('payment').then((l) => { if (!l.length) throw new Error('none'); }), /none/);
  // both edit the same client offline: different fields both kept; the same field, the later wins
  await own.store.update(c.id, { phone: '0918 111 1111', notes: 'owner' });
  await new Promise((ok) => setTimeout(ok, 5));
  await tab.store.update(c.id, { notes: 'seamstress' });
  await own.sync(); await tab.sync(); await own.sync();
  for (const d of [own, tab]) {
    const x = await d.store.get(c.id);
    assert.equal(x.phone, '0918 111 1111'); assert.equal(x.notes, 'seamstress'); assert.equal(x.name, 'Made-up Client');
  }
  // archive travels too; applying the same change again changes nothing
  await own.store.archive(c.id); await own.sync(); await tab.sync();
  assert.equal((await tab.store.get(c.id)).archived, true);
  await own.store.restore(c.id); await own.sync(); await tab.sync();
  assert.equal((await tab.store.get(c.id)).archived, false);
  assert.equal(await tab.store.applyRemote({ kind: 'archive', id: c.id, type: 'client', hlc: '000000000000001-000000-old' }), true);
  assert.equal((await tab.store.get(c.id)).archived, false, 'an older change does not win');
  assert.equal(await tab.store.applyRemote({ kind: 'set', id: 'p9', type: 'payment', fields: { amount: '1' }, hlc: 'x' }), false, 'no key: not applied');
  // the lost tablet is taken out: its wrapped keys go
  await K.dismiss(own.rem, 'tablet');
  assert.ok(!(await K.members(own.rem)).devices.tablet);
  assert.equal((await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys })).state, 'asked');
  await K.admit(own.rem, own.keys, 'tablet', 'accounting'); // let back in with money
  assert.ok((await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys })).keys.finance);
  await K.admit(own.rem, own.keys, 'tablet', 'seamstress'); // a role change re-wraps
  assert.ok(!(await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys })).keys.finance);
  assert.equal(await K.rekey(tab.backend, { studio: tab.keys.studio }, {}), 0, 'nothing to re-seal without the new key');
  // a new money key after a device is out: the devices still in get it, with a new generation
  await K.admit(own.rem, own.keys, 'tablet', 'accounting');
  const before = await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys });
  const next = await K.rotate(own.rem, own.keys, ['finance']);
  const after = await K.join({ rem: tab.rem, device: 'tablet', pair: tab.pair, user: 'ana', keys: tab.keys });
  assert.equal(after.gen, before.gen + 1); assert.equal(after.role, 'accounting');
  const probe = await K.sealChanges(next.finance, 'finance', [{ ok: 1 }]);
  assert.deepEqual(await K.openChanges(after.keys, probe), [{ ok: 1 }], 'the new key reached her');
  await assert.rejects(K.openChanges(before.keys, probe), 'the old key does not open what comes after');
});

test('backup: the records stay sealed, the keys open only with the passphrase; restoring keeps what is newer', async () => {
  const keys = { studio: await newScopeKey(), finance: await newScopeKey() }, backend = memoryBackend(), st = openStore({ backend, keys });
  const c = await st.create('client', { name: 'Made-up Client' }); await st.create('payment', { amount: '100' });
  await assert.rejects(K.backup(st, keys, 'short'), /at least 10/);
  const text = await K.backup(st, keys, 'correct horse battery', '2027-01-10T00:00:00Z');
  assert.ok(!text.includes('Made-up') && JSON.parse(text).records.length === 2 && JSON.parse(text).made.startsWith('2027'));
  await assert.rejects(K.readBackup(text, 'wrong passphrase!'), /Wrong passphrase/);
  await assert.rejects(K.readBackup('{"x":1}', 'x'), /not a Studio backup/);
  await assert.rejects(K.readBackup('not json', 'x'), /not a Studio backup/);
  const got = await K.readBackup(text, 'correct horse battery');
  const fresh = memoryBackend();
  assert.equal(await K.restoreInto(fresh, got.records), 2);
  const back = openStore({ backend: fresh, keys: got.keys });
  assert.equal((await back.get(c.id)).name, 'Made-up Client');
  await back.update(c.id, { name: 'Made-up Renamed' });
  assert.equal(await K.restoreInto(fresh, got.records), 0, 'the newer here is kept');
  assert.equal((await back.get(c.id)).name, 'Made-up Renamed');
  const lite = await K.backup(openStore({ backend, keys: { studio: keys.studio } }), { studio: keys.studio, finance: null }, 'correct horse battery');
  assert.ok(!(await K.readBackup(lite, 'correct horse battery')).keys.finance, 'a backup without money keys holds none');
});

test('sealed change files open only with their scope\'s key', async () => {
  const s = await newScopeKey(), f = await newScopeKey();
  const text = await K.sealChanges(f, 'finance', [{ kind: 'set', id: 'p', type: 'payment', fields: { amount: '1' }, hlc: '1' }]);
  assert.equal(await K.openChanges({ studio: s }, text), null);
  assert.equal((await K.openChanges({ studio: s, finance: f }, text))[0].fields.amount, '1');
  await assert.rejects(K.openChanges({ finance: s }, text));
});

test('review fixes: concurrent saves keep every outbox entry; a change queued during a sync stays; a 409 on joining retries once', async () => {
  const keys = { studio: await newScopeKey(), finance: await newScopeKey() }, box = K.memoryKv();
  await Promise.all([1, 2, 3, 4, 5].map((n) => K.queue(box, keys, 'studio', { kind: 'set', id: `c${n}`, type: 'client', fields: { n }, hlc: String(n) })));
  assert.equal(await K.waiting(box), 5, 'none dropped');
  const gh = fakeGitHub(), rem = K.remote({ token: 't', repo, fetchFn: gh.fetch }), store = openStore({ backend: memoryBackend(), keys });
  const slow = { ...rem, push: async (...a) => { await K.queue(box, keys, 'studio', { kind: 'set', id: 'late', type: 'client', fields: { n: 9 }, hlc: '9' }); return rem.push(...a); } };
  await K.syncRound({ rem: slow, box, store, keys, device: 'd1' });
  assert.equal(await K.waiting(box), 1, 'the change made meanwhile waits for the next round');
  // joining: someone else wrote keys.json between the read and the write
  const pair = await deviceKeys();
  await K.join({ rem, device: 'owner', pair: await deviceKeys(), user: 'boss', keys });
  let first = true;
  const racy = { ...rem, putJSON: async (...a) => { if (first) { first = false; throw new Error('Sync: saving keys.json failed (GitHub 409).'); } return rem.putJSON(...a); } };
  assert.equal((await K.join({ rem: racy, device: 'd2', pair, user: 'ana', keys })).state, 'asked');
  const never = { ...rem, putJSON: async () => { throw new Error('409'); } };
  await assert.rejects(K.join({ rem: never, device: 'd3', pair: await deviceKeys(), user: 'x', keys }), /Someone else just changed/);
  // backups: the same Studio's keys, or another's; restored records reported for sync
  const other = { studio: await newScopeKey(), finance: await newScopeKey() };
  assert.equal(await K.sameKeys(keys, keys), true); assert.equal(await K.sameKeys(keys, other), false); assert.equal(await K.sameKeys({ studio: keys.studio }, keys), true);
  const seen = []; await K.restoreInto(memoryBackend(), [{ id: 'r1', v: 1 }], async (r) => seen.push(r.id));
  assert.deepEqual(seen, ['r1']);
});

test('an order keeps no money: a price from before 1.50 moves to the money scope; without that key it stays for the owner', async () => {
  const { priced } = await import('../js/studio/kit.js');
  const keys = { studio: await newScopeKey(), finance: await newScopeKey() }, backend = memoryBackend(), st = openStore({ backend, keys });
  const o = await st.create('order', { number: 'ORD-1', price: '100', schedule: [{ share: '100' }] });
  const seam = openStore({ backend, keys: { studio: keys.studio } });
  assert.equal((await priced(seam, [await seam.get(o.id)]))[0].price, null, 'a seamstress sees no price');
  assert.equal((await seam.get(o.id)).price, '100', 'left for the owner to move');
  const [p] = await priced(st, [await st.get(o.id)]);
  assert.equal(p.price, '100'); assert.equal((await st.get(o.id)).price, null, 'moved out of the order');
  assert.equal((await priced(st, [await st.get(o.id)]))[0].price, '100', 'and found again in the money scope');
});
