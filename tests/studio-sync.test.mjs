// Studio sync (story 11.0 G2, G5; spec studio-data "Offline edits on two devices", "A payment entered twice"):
// two devices offline, each changing a different field, then syncing through a fake GitHub. Made-up data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hlcClock, hlcMs, merge, view, remote, syncOnce } from '../js/studio/sync.js';

function fakeGitHub({ fail = null } = {}) {
  const g = { files: {}, refs: { main: 'a'.repeat(40) }, blobs: {} };
  g.fetch = async (url, init = {}) => {
    const u = new URL(url), path = u.pathname.replace('/repos/me/app', ''), m = init.method ?? 'GET';
    const res = (status, body = {}) => ({ ok: status < 300, status, json: async () => body });
    if (fail?.(m, path)) return res(500);
    if (path === '') return res(200, { default_branch: 'main' });
    if (path.startsWith('/git/ref/heads/')) { const b = decodeURIComponent(path.slice(15)); return g.refs[b] ? res(200, { object: { sha: g.refs[b] } }) : res(404); }
    if (path === '/git/refs') { const b = JSON.parse(init.body); g.refs[b.ref.slice(11)] = b.sha; return res(201); }
    if (path.startsWith('/git/blobs/')) return res(200, { content: g.blobs[path.slice(11)] });
    const file = path.slice(10);
    if (m === 'PUT') { if (g.files[file]) return res(422); const sha = `s${Object.keys(g.files).length}`; g.files[file] = sha; g.blobs[sha] = JSON.parse(init.body).content; return res(201); }
    const kids = Object.keys(g.files).filter((f) => f.startsWith(`${file}/`)).map((f) => f.slice(file.length + 1));
    if (!kids.length) return res(404);
    const names = [...new Set(kids.map((k) => k.split('/')[0]))];
    return res(200, names.map((n) => (kids.includes(n) ? { name: n, type: 'file', sha: g.files[`${file}/${n}`] } : { name: n, type: 'dir' })));
  };
  return g;
}
const repo = { owner: 'me', repo: 'app' }, plain = async (t) => t;

test('clock: ordered, monotonic, takes in what it sees', () => {
  let t = 1000; const c = hlcClock('ipad', () => t);
  const a = c(), b = c(); t = 900; const d = c(); assert.ok(a < b && b < d, 'never goes back');
  c.see('000000000005000-000000-iphone'); assert.ok(c() > '000000000005000', 'jumps past a later clock'); assert.equal(hlcMs(a), 1000);
  c.see('000000000000001-000000-x'); assert.ok(c() > '000000000005000');
  assert.ok(hlcMs(hlcClock('real')()) > 1.7e12, 'the real clock by default');
});
test('merge: field by field, latest wins, order and repeats do not matter; events once', () => {
  const c1 = { kind: 'set', id: 'c1', type: 'client', fields: { phone: '1', notes: 'a' }, hlc: '1' }, c2 = { kind: 'set', id: 'c1', fields: { notes: 'b' }, hlc: '2' };
  const e = { kind: 'event', event: { id: 'pay1', kind: 'payment', amount: '9500.63' } };
  const a = merge({ records: {}, events: {} }, [c1, c2, e, e]), b = merge({ records: {}, events: {} }, [c2, e, c1]);
  assert.deepEqual(view(a.records.c1), view(b.records.c1)); assert.equal(view(a.records.c1).notes, 'b'); assert.equal(view(a.records.c1).phone, '1');
  assert.equal(Object.keys(a.events).length, 1, 'the payment counted once');
  const ar = merge(a, [{ kind: 'archive', id: 'c1', hlc: '3' }, { kind: 'restore', id: 'c1', hlc: '0' }]);
  assert.equal(view(ar.records.c1).archived, true, 'the later archive wins over an older restore');
  assert.throws(() => merge(a, [{ kind: 'event', event: {} }]), /needs an id/);
  assert.throws(() => merge(a, [{ kind: 'set', id: 'x' }]), /needs an id and a clock/);
  assert.throws(() => merge(a, [{ kind: 'rename', id: 'x', hlc: '1' }]), /Not a change/);
});
test('two devices offline, then sync: both changes kept, nothing lost or duplicated, no write conflict', async () => {
  const g = fakeGitHub(), rem = remote({ token: 't', repo, fetchFn: g.fetch });
  const base = { kind: 'set', id: 'c1', type: 'client', fields: { name: 'Made-up Client', phone: '0917', notes: '' }, hlc: '000000000000001-000000-ipad' };
  let ipad = { state: merge({ records: {}, events: {} }, [base]), seen: {} };
  let iphone = { state: { records: {}, events: {} }, seen: {} };
  ipad = { ...ipad, ...(await syncOnce({ ...ipad, outbox: [{ seq: 1, changes: [base] }], device: 'ipad', rem, seal: plain, open: plain })) };
  iphone = { ...iphone, ...(await syncOnce({ ...iphone, device: 'iphone', rem, seal: plain, open: plain })) };
  assert.equal(view(iphone.state.records.c1).name, 'Made-up Client');
  // offline: each changes a different field, and the same payment is recorded on both
  const pay = { kind: 'event', event: { id: 'pay-1', amount: '9500.63' } };
  const a = [{ kind: 'set', id: 'c1', fields: { phone: '0918' }, hlc: '000000000000005-000000-ipad' }, pay];
  const b = [{ kind: 'set', id: 'c1', fields: { notes: 'prefers silk' }, hlc: '000000000000006-000000-iphone' }, pay];
  ipad.state = merge(ipad.state, a); iphone.state = merge(iphone.state, b);
  const r1 = await syncOnce({ ...ipad, outbox: [{ seq: 2, changes: a }], device: 'ipad', rem, seal: plain, open: plain });
  const r2 = await syncOnce({ ...iphone, outbox: [{ seq: 1, changes: b }], device: 'iphone', rem, seal: plain, open: plain });
  const r3 = await syncOnce({ state: r1.state, seen: r1.seen, device: 'ipad', rem, seal: plain, open: plain });
  for (const s of [r2.state, r3.state]) {
    assert.deepEqual([view(s.records.c1).phone, view(s.records.c1).notes, view(s.records.c1).name], ['0918', 'prefers silk', 'Made-up Client']);
    assert.equal(Object.keys(s.events).length, 1);
  }
  assert.deepEqual(r2.sent, [1]); assert.deepEqual(Object.keys(g.files).sort(), ['ops/ipad/00000001.json', 'ops/ipad/00000002.json', 'ops/iphone/00000001.json']);
  assert.equal(r3.seen.iphone, 1);
  // pulling again brings nothing new
  assert.deepEqual(await rem.pull(r3.seen), []);
});
test('sync failures say what failed; the branch is made once; nothing to pull before anyone wrote', async () => {
  const g = fakeGitHub(), rem = remote({ token: 't', repo, fetchFn: g.fetch });
  assert.deepEqual(await rem.pull(), []);
  await rem.ensureBranch(); await rem.ensureBranch(); assert.ok(g.refs['studio-data']);
  const down = remote({ token: 't', repo, fetchFn: fakeGitHub({ fail: (m, p) => p.startsWith('/contents/ops/') && m === 'PUT' }).fetch });
  await assert.rejects(down.push('ipad', 1, 'x'), /sending changes failed \(GitHub 500\)/);
  const odd = remote({ token: 't', repo, fetchFn: fakeGitHub({ fail: (m, p) => p.startsWith('/git/ref/heads/studio') }).fetch });
  await assert.rejects(odd.ensureBranch(), /reading the sync branch failed/);
});
