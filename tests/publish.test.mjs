// Publishing the users file to GitHub (1.39.2, story 10.9): the repository, the token kept encrypted for one person on
// one device, the API calls (mocked), the base check (no lost update) and each way GitHub can refuse. Made-up tokens only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { useDeviceStore } from '../js/devicekey.js';
import { repoOf, cleanToken, saveToken, loadToken, hasToken, forgetToken, gitBlobSha, githubMessage, publishUsers, API, PAGES_BRANCH, TOKEN_KEY, NEEDS_LOCK, STALE } from '../js/publish.js';
import { readJSON, writeJSON } from '../js/store.js';

const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
const TOKEN = `github_pat_${'A1b2'.repeat(10)}`;
const K = new Uint8Array(32).fill(7), K2 = new Uint8Array(32).fill(9);

test('the repository from the page; a fine-grained token as pasted', () => {
  const doc = (content) => ({ querySelector: () => (content == null ? null : { content }) });
  assert.deepEqual(repoOf(doc('rvmendillo/basic_bodice')), { owner: 'rvmendillo', repo: 'basic_bodice' });
  for (const bad of ['', 'nope', 'a/b/c', '-x/y', 'x/..', null]) assert.equal(repoOf(doc(bad)), null, String(bad));
  assert.equal(repoOf(undefined), null);
  assert.equal(cleanToken(`  ${TOKEN}\n`), TOKEN);
  for (const bad of ['', 'password123', 'github_pat_short', `github_pat_${'a'.repeat(30)} extra`, `ghp_${'x'.repeat(36)}`, null]) assert.equal(cleanToken(bad), null, String(bad));
});

test('the token: encrypted for one person on this device; another device, person or key opens nothing; forgotten on request', async () => {
  const phone = memory(), other = memory();
  useDeviceStore(phone);
  await assert.rejects(saveToken(TOKEN, {}), { message: NEEDS_LOCK });
  await assert.rejects(saveToken(TOKEN, null), { message: NEEDS_LOCK });
  assert.equal(await loadToken(null), null, 'no person in: nothing opens');
  await assert.rejects(saveToken(`ghp_${'x'.repeat(36)}`, { K, user: 'u1' }), /classic token reaches every repository/);
  await assert.rejects(saveToken('not a token', { K, user: 'u1' }), /not a GitHub token/);
  assert.equal(await loadToken({ K, user: 'u1' }), null); assert.equal(hasToken('u1'), false); assert.equal(hasToken(''), false);
  await saveToken(TOKEN, { K, user: 'u1' });
  await saveToken(`github_pat_${'Z9'.repeat(12)}`, { K: K2, user: 'u2' });
  assert.equal(hasToken('u1'), true); assert.equal(hasToken('u2'), true);
  assert.ok(!JSON.stringify(readJSON(TOKEN_KEY)).includes(TOKEN.slice(11)), 'never kept readable');
  assert.equal(await loadToken({ K, user: 'u1' }), TOKEN);
  assert.equal(await loadToken({ K: K2, user: 'u1' }), null, 'another person\'s key opens nothing');
  assert.equal(await loadToken({ user: 'u1' }), null, 'locked: no key, nothing opens');
  useDeviceStore(other);
  assert.equal(await loadToken({ K, user: 'u1' }), null, 'a copy of the storage on another device opens nothing');
  useDeviceStore(phone);
  forgetToken('u1'); assert.equal(hasToken('u1'), false); assert.equal(hasToken('u2'), true);
  forgetToken('u2'); assert.equal(readJSON(TOKEN_KEY), null);
  writeJSON(TOKEN_KEY, ['junk']); assert.equal(hasToken('0'), false); forgetToken('0'); assert.equal(readJSON(TOKEN_KEY), null);
  useDeviceStore(null);
});

test('the token is kept under the key the app reads (js/app.js shows whether one is kept without loading this module)', () => {
  assert.equal(TOKEN_KEY, 'bodice.ghToken.v1');
});

test('the git blob sha matches git\'s', async () => {
  for (const t of ['', '{"v":4}', 'naïve ✂︎\n']) {
    const b = Buffer.from(t);
    assert.equal(await gitBlobSha(t), createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'));
  }
});

/** A mocked GitHub: the default branch, the users file on each branch (or none), the commits made. */
function mockGitHub({ main = 'claude/main', files, status = {}, offline = false } = {}) {
  const calls = [], remote = { ...files };
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, init });
    if (offline) throw new TypeError('Failed to fetch');
    const u = new URL(url), method = init.method ?? 'GET', code = Object.entries(status).find(([k]) => `${method} ${u.pathname}`.startsWith(k))?.[1];
    const reply = (s, body) => ({ ok: s < 400, status: s, json: async () => body });
    if (code) return reply(code, {});
    if (u.pathname === '/repos/rvmendillo/basic_bodice') return reply(200, { default_branch: main });
    if (method === 'GET') { const t = remote[u.searchParams.get('ref')]; return t == null ? reply(404, {}) : reply(200, { sha: await gitBlobSha(t) }); }
    const body = JSON.parse(init.body);
    if ((remote[body.branch] == null ? undefined : await gitBlobSha(remote[body.branch])) !== body.sha) return reply(409, {});
    remote[body.branch] = Buffer.from(body.content, 'base64').toString();
    return reply(200, { content: {} });
  };
  return { calls, fetchFn, remote };
}
const repo = { owner: 'rvmendillo', repo: 'basic_bodice' };

test('publish: to the default branch and gh-pages, with the token, fresh (no cache), each with the sha of the base', async () => {
  const gh = mockGitHub({ files: { 'claude/main': 'old', [PAGES_BRANCH]: 'old' } });
  assert.deepEqual(await publishUsers('{"v":4}', { base: 'old', token: TOKEN, fetchFn: gh.fetchFn, repo, message: 'Notes: Approved Ana' }), ['claude/main', PAGES_BRANCH]);
  assert.ok(gh.calls.every((c) => c.url.startsWith(`${API}/repos/rvmendillo/basic_bodice`) && c.init.headers.Authorization === `Bearer ${TOKEN}` && c.init.cache === 'no-store'), 'to GitHub\'s API only, never a cached answer');
  const puts = gh.calls.filter((c) => c.init.method === 'PUT');
  assert.ok(puts.every((c) => c.init.headers['Content-Type'] === 'application/json' && JSON.parse(c.init.body).message === 'Notes: Approved Ana'));
  assert.deepEqual(gh.remote, { 'claude/main': '{"v":4}', [PAGES_BRANCH]: '{"v":4}' });
  assert.ok(gh.calls.some((c) => c.url.endsWith(`/contents/notes/users.enc.json?ref=${encodeURIComponent('claude/main')}`)));
  // gh-pages as the default branch: once; no file yet and no base: created
  const one = mockGitHub({ main: PAGES_BRANCH, files: {} });
  assert.deepEqual(await publishUsers('x', { token: TOKEN, fetchFn: one.fetchFn, repo }), [PAGES_BRANCH]);
  assert.equal(JSON.parse(one.calls.at(-1).init.body).sha, undefined);
  assert.equal(one.remote[PAGES_BRANCH], 'x');
});

test('publish: a base older than either branch writes nothing (no lost update)', async () => {
  for (const files of [{ 'claude/main': 'newer', [PAGES_BRANCH]: 'old' }, { 'claude/main': 'old', [PAGES_BRANCH]: 'newer' }, { 'claude/main': 'old' }]) {
    const gh = mockGitHub({ files });
    await assert.rejects(publishUsers('mine', { base: 'old', token: TOKEN, fetchFn: gh.fetchFn, repo }), { message: STALE });
    assert.equal(gh.calls.filter((c) => c.init.method === 'PUT').length, 0, JSON.stringify(files));
  }
});

test('publish: tried again after it was cut off halfway, it finishes (the branch already published is not written again)', async () => {
  const gh = mockGitHub({ files: { 'claude/main': 'mine', [PAGES_BRANCH]: 'old' } });
  assert.deepEqual(await publishUsers('mine', { base: 'old', token: TOKEN, fetchFn: gh.fetchFn, repo }), ['claude/main', PAGES_BRANCH]);
  assert.deepEqual(gh.calls.filter((c) => c.init.method === 'PUT').map((c) => JSON.parse(c.init.body).branch), [PAGES_BRANCH]);
  assert.deepEqual(gh.remote, { 'claude/main': 'mine', [PAGES_BRANCH]: 'mine' });
});

test('publish: each refusal says what to do; nothing without a token or a repository', async () => {
  const fail = (opts) => publishUsers('x', { base: 'old', token: TOKEN, repo, fetchFn: mockGitHub({ files: { 'claude/main': 'old', [PAGES_BRANCH]: 'old' }, ...opts }).fetchFn }).then(() => 'no error', (e) => e.message);
  assert.match(await fail({ status: { 'GET /repos/rvmendillo/basic_bodice': 401 } }), /refused the token/);
  assert.match(await fail({ status: { 'PUT ': 403 } }), /Contents: Read and write/);
  assert.match(await fail({ status: { 'GET /repos/rvmendillo/basic_bodice': 404 } }), /did not find the repository/);
  assert.equal(await fail({ status: { 'PUT ': 409 } }), STALE);
  assert.match(await fail({ offline: true }), /could not be reached/);
  assert.match(githubMessage(500), /error \(500\)/);
  assert.equal(githubMessage(422), STALE);
  await assert.rejects(publishUsers('x', { token: '', repo }), /Keep a GitHub token first/);
  await assert.rejects(publishUsers('x', { token: TOKEN, repo: null }), /does not know its GitHub repository/);
  const f = globalThis.fetch, gh = mockGitHub({ files: { 'claude/main': 'old', [PAGES_BRANCH]: 'old' } });
  globalThis.fetch = gh.fetchFn;
  assert.equal((await publishUsers('new', { base: 'old', token: TOKEN, repo })).length, 2, 'the browser\'s fetch by default');
  globalThis.fetch = f;
  globalThis.document = { querySelector: () => null };
  await assert.rejects(publishUsers('x', { token: TOKEN }), /does not know its GitHub repository/, 'the page\'s repository by default');
  delete globalThis.document;
});
