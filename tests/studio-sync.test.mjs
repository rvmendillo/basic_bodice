// The Studio's clock and its side of GitHub (story 11.0 G2, G5; spec studio-data): the sync branch holds only the sync's
// files, starts no builds, and says plainly what went wrong. A stand-in GitHub (tests/helpers/github.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { hlcClock, remote, conflicted, GitHubError } from '../js/studio/sync.js';
import { fakeGitHub } from './helpers/github.mjs';

const repo = { owner: 'me', repo: 'app' };
const to = (gh) => remote({ token: 't', repo, fetchFn: gh.fetch });

test('clock: ordered, monotonic, takes in what it sees', () => {
  let t = 1000; const c = hlcClock('ipad', () => t);
  const a = c(), b = c(); t = 900; const d = c(); assert.ok(a < b && b < d, 'never goes back');
  c.see('000000000005000-000007-iphone'); assert.equal(c(), '000000000005000-000008-ipad', 'after a later clock, its counter too');
  c.see('000000000000001-000000-x'); c.see('odd'); assert.ok(c() > '000000000005000');
  assert.ok(Number(hlcClock('real')().split('-')[0]) > 1.7e12, 'the real clock by default');
});
test('the sync branch: made once, with none of the app\'s files, and no commit on it starts a build', async () => {
  const gh = fakeGitHub(), rem = to(gh);
  assert.equal(await rem.head(), null); assert.equal(await rem.getJSON('keys.json'), null);
  await rem.ensureBranch(); await rem.ensureBranch();
  assert.deepEqual(gh.paths(), ['README.md']); assert.ok(!gh.text('README.md').includes('html'));
  assert.deepEqual(await rem.list(await rem.head()), [], 'nothing written yet');
  await rem.push('ipad', 2, 'two'); await rem.push('ipad', 10, 'ten'); await rem.push('iphone', 1, 'één'.normalize('NFC').replace(/é/g, 'e'));
  await rem.putJSON('keys.json', { v: 1, who: 'ñ ₱' }, null, 'Studio: the first device');
  const files = await rem.list(await rem.head());
  assert.deepEqual(files.map((f) => [f.device, f.seq]), [['ipad', 2], ['ipad', 10], ['iphone', 1]]);
  assert.equal(await rem.read(files[1]), 'ten');
  const got = await rem.getJSON('keys.json'); assert.equal(got.json.who, 'ñ ₱', 'any letters, whole');
  await rem.putJSON('keys.json', { v: 2 }, got.sha, 'Studio: a role');
  for (const [, c] of gh.commits) if (c.message !== 'start') assert.match(c.message, /\[skip ci\]$/);
  assert.deepEqual(gh.paths('main'), ['index.html'], 'the app\'s own branch is untouched');
});
test('a file number already used, and a keys file someone else just wrote, are refused as conflicts', async () => {
  const gh = fakeGitHub(), rem = to(gh);
  await rem.ensureBranch(); await rem.push('ipad', 1, 'a');
  await assert.rejects(rem.push('ipad', 1, 'b'), (e) => conflicted(e) && /sending changes failed \(GitHub 422\)/.test(e.message));
  await rem.putJSON('keys.json', { v: 1 }, null, 'x'); const { sha } = await rem.getJSON('keys.json'); await rem.putJSON('keys.json', { v: 2 }, sha, 'x');
  await assert.rejects(rem.putJSON('keys.json', { v: 3 }, sha, 'x'), (e) => conflicted(e) && e.status === 409);
  assert.ok(!conflicted(new Error('no')));
});
test('many files become one in a single commit; refused when another device wrote meanwhile; long lists are read in full', async () => {
  const gh = fakeGitHub({ treeLimit: 4 }), rem = to(gh);
  await rem.ensureBranch();
  for (let n = 1; n <= 4; n++) await rem.push('ipad', n, `file ${n}`);
  await rem.push('iphone', 1, 'other');
  const head = await rem.head();
  assert.equal((await rem.list(head)).length, 5, 'GitHub cut the list short: read folder by folder');
  await rem.replace('ipad', [{ seq: 5, text: 'all four' }], [1, 2, 3, 4], head);
  assert.deepEqual(gh.paths(), ['README.md', 'ops/ipad/00000005.json', 'ops/iphone/00000001.json']); assert.equal(gh.text('ops/ipad/00000005.json'), 'all four');
  await assert.rejects(rem.replace('ipad', [{ seq: 6, text: 'x' }], [5], head), (e) => conflicted(e)); assert.ok(gh.paths().includes('ops/ipad/00000005.json'));
});
test('what went wrong is said plainly: no internet, a token no longer valid, one that may not write', async () => {
  const gh = fakeGitHub(), rem = to(gh);
  gh.down = true; await assert.rejects(rem.head(), (e) => e instanceof GitHubError && e.status === 0 && /needs the internet: your changes stay saved here/.test(e.message));
  gh.down = false; await rem.ensureBranch();
  gh.before = () => 401; await assert.rejects(rem.push('ipad', 1, 'x'), /GitHub 401: the GitHub token is no longer valid/);
  gh.before = () => 403; await assert.rejects(rem.push('ipad', 1, 'x'), /may not write to this repository/);
  gh.before = () => 500; await assert.rejects(rem.push('ipad', 1, 'x'), /sending changes failed \(GitHub 500\)\./);
  const odd = fakeGitHub(); odd.before = (m, p) => (p === '/git/refs' ? 500 : 0);
  await assert.rejects(to(odd).ensureBranch(), /making the sync branch failed/);
  // two devices make the branch at the same moment: the second goes on with the first's
  const both = fakeGitHub(); both.before = (m, p) => { if (p === '/git/refs') { both.before = null; both.refs.set('studio-data', both.refs.get('main')); } return 0; };
  await to(both).ensureBranch(); assert.ok(both.refs.has('studio-data'));
});
