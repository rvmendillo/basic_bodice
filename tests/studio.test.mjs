// Story 10.7: the Studio render's seal is the same in the app (js/studio.js) and the job (scripts/studio/seal.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { newKeyPair, seal, open, packRequest, unpackRequest, url64, from64 } from '../js/studio.js';

const py = (code, input = '') => execFileSync('python3', ['-c', `import sys; sys.path.insert(0, 'scripts/studio'); from seal import *\n${code}`], { input, encoding: 'utf8' }).trim();

test('seal: opened only with the right key and purpose; any change is refused', async () => {
  const me = await newKeyPair(), other = await newKeyPair();
  const s = await seal(me.publicRaw, new Uint8Array([1, 2, 3]), 'request');
  assert.deepEqual([...await open(s, me.privateKey, me.publicRaw, 'request')], [1, 2, 3]);
  await assert.rejects(open(s, other.privateKey, other.publicRaw, 'request'));
  await assert.rejects(open(s, me.privateKey, me.publicRaw, 'result'), undefined, 'the purpose is bound');
  const o = JSON.parse(s); o.ct = url64(from64(o.ct).map((b, i) => (i === 0 ? b ^ 1 : b)));
  await assert.rejects(open(JSON.stringify(o), me.privateKey, me.publicRaw, 'request'));
  await assert.rejects(open('{"v":2}', me.privateKey, me.publicRaw, 'request'), /not a sealed render/);
  await assert.rejects(open(JSON.stringify({ v: 1, epk: 'AA', iv: 'AA', ct: 'AA' }), me.privateKey, me.publicRaw, 'request'), /not a sealed render/);
});

test('seal: the app and the render job read each other (Python cryptography)', async () => {
  // the job's key pair, made by Python; the app seals to it, Python opens it
  const [privB64, pubB64] = py("k = X25519PrivateKey.generate(); from cryptography.hazmat.primitives import serialization as s\nprint(url64(k.private_bytes(s.Encoding.Raw, s.PrivateFormat.Raw, s.NoEncryption())), url64(raw(k.public_key())))").split(' ');
  const sealed = await seal(from64(pubB64), new TextEncoder().encode('made-up photos'), 'request');
  assert.equal(py(`print(open_(sys.stdin.read(), private_from_b64('${privB64}'), 'request').decode())`, sealed), 'made-up photos');
  // the job seals the result to the app's one-time key; the app opens it
  const me = await newKeyPair();
  const back = py(`print(seal(from64('${url64(me.publicRaw)}'), b'made-up render', 'result'))`);
  assert.equal(new TextDecoder().decode(await open(back, me.privateKey, me.publicRaw, 'result')), 'made-up render');
});

test('a request packs 3 to 22 photos, the look and the reply key; the job unpacks the same', async () => {
  const me = await newKeyPair(), photos = [new Uint8Array([1]), new Uint8Array([2, 2]), new Uint8Array([3, 3, 3])];
  const b = packRequest(photos, { sex: 'female', hair: 'bob02' }, me.publicRaw), u = unpackRequest(b);
  assert.deepEqual(u.photos.map((p) => [...p]), [[1], [2, 2], [3, 3, 3]]);
  assert.deepEqual([...u.reply], [...me.publicRaw]); assert.equal(u.look.hair, 'bob02');
  assert.equal(py("import base64\nlook, reply, photos = unpack_request(base64.b64decode(sys.stdin.read()))\nprint(look['hair'], len(photos), [len(p) for p in photos])", Buffer.from(b).toString('base64')), "bob02 3 [1, 2, 3]");
  assert.throws(() => packRequest(photos.slice(0, 2), {}, me.publicRaw), /3 to 22/);
  assert.throws(() => packRequest(Array(23).fill(new Uint8Array(1)), {}, me.publicRaw), /3 to 22/);
});

// The way there and back (story 10.7): a fake GitHub, the app's side (js/studio.js) and the job's (job.py pack, seal.py).
import { makeStudioKey, publishStudioKey, studioKey, submitRender, fetchRender, unpackFiles, BRANCH } from '../js/studio.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function fakeGitHub({ fail = null } = {}) {
  const g = { files: {}, refs: { main: 'a'.repeat(40) }, calls: [] };
  g.fetch = async (url, init = {}) => {
    const u = new URL(url), path = u.pathname.replace('/repos/me/app', ''), m = init.method ?? 'GET';
    g.calls.push({ m, path, auth: init.headers.Authorization, branch: init.body && JSON.parse(init.body).branch });
    const res = (status, body = {}) => ({ ok: status < 300, status, json: async () => body });
    if (fail && fail(m, path)) return res(500);
    if (path === '') return res(200, { default_branch: 'main' });
    if (path.startsWith('/git/ref/heads/')) { const b = decodeURIComponent(path.slice(15)); return g.refs[b] ? res(200, { object: { sha: g.refs[b] } }) : res(404); }
    if (path === '/git/refs') { const b = JSON.parse(init.body); g.refs[b.ref.slice(11)] = b.sha; return res(201); }
    if (path.startsWith('/git/blobs/')) { const f = Object.values(g.files).find((x) => x.sha === path.slice(11)); return f ? res(200, { content: f.content }) : res(404); }
    const file = path.slice(10);
    if (m === 'GET') return g.files[file] ? res(200, { sha: g.files[file].sha, content: g.files[file].content }) : res(404);
    if (m === 'DELETE') { delete g.files[file]; return res(200); }
    const body = JSON.parse(init.body);
    g.files[file] = { content: body.content, sha: String(Object.keys(g.files).length + 1).padStart(40, '0'), branch: body.branch, had: body.sha };
    return res(201);
  };
  return g;
}
const repo = { owner: 'me', repo: 'app' }, token = 'github_pat_madeup';

test('studio: set up, send, the job renders, fetch: sealed both ways, opened only here, deleted once fetched', async () => {
  const g = fakeGitHub(), a = { token, repo, fetchFn: g.fetch };
  assert.equal(await studioKey(a), null, 'not set up yet');
  const k = await makeStudioKey();
  await publishStudioKey(k.publicRaw, a);
  await publishStudioKey(k.publicRaw, a); // again: replaces it (with the old file's sha)
  assert.equal(g.files['studio.pub'].branch, 'main');
  assert.ok(g.files['studio.pub'].had, 'the second publish names the file it replaces');
  assert.deepEqual([...await studioKey(a)], [...k.publicRaw]);
  const photos = [1, 2, 3].map((n) => new Uint8Array([0xff, 0xd8, 0xff, n]));
  const { id, reply } = await submitRender(photos, { sex: 'female' }, { studioRaw: k.publicRaw, ...a, id: 'r1' });
  assert.ok(g.refs[BRANCH], 'the studio branch is made from the default branch');
  assert.equal(g.files['requests/r1.json'].branch, BRANCH);
  assert.ok(g.calls.every((c) => c.auth === `Bearer ${token}`));
  await submitRender(photos, {}, { studioRaw: k.publicRaw, ...a, id: 'r2' }); // the branch is there now: not made again
  assert.equal(g.calls.filter((c) => c.path === '/git/refs').length, 1);
  assert.equal(await fetchRender(id, reply, a), null, 'not rendered yet');
  // the job, with the secret as STUDIO_KEY: opens the request, checks it, seals a render back
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  writeFileSync(join(dir, 'front.png'), 'png!'); writeFileSync(join(dir, 'turn.mp4'), 'mp4!');
  const reqText = Buffer.from(g.files['requests/r1.json'].content, 'base64').toString();
  const sealed = execFileSync('python3', ['-c', `import sys, os; sys.path.insert(0, 'scripts/studio'); from seal import *; import job
look, reply, photos = unpack_request(open_(sys.stdin.read(), private_from_b64(os.environ['K']), 'request'))
assert look == {'sex': 'female'} and [p[3] for p in photos] == [1, 2, 3]
print(seal(reply, job.pack(sys.argv[1]), 'result'))`, dir], { input: reqText, encoding: 'utf8', env: { ...process.env, K: k.secret } }).trim();
  g.files['results/r1.json'] = { content: Buffer.from(sealed).toString('base64'), sha: 'f'.repeat(40) };
  const { files, deleted } = await fetchRender(id, reply, a);
  assert.ok(deleted);
  assert.deepEqual(Object.keys(files), ['front.png', 'turn.mp4']);
  assert.equal(new TextDecoder().decode(files['turn.mp4']), 'mp4!');
  assert.ok(!g.files['results/r1.json'], 'deleted from GitHub once fetched');
  const other = await newKeyPair();
  g.files['results/r1.json'] = { content: Buffer.from(sealed).toString('base64'), sha: 'f'.repeat(40) };
  await assert.rejects(fetchRender(id, other, { ...a, remove: false }), 'another key cannot open it');
  assert.ok(g.files['results/r1.json'], 'kept when asked');
  // the delete refused by GitHub: the render still comes, and says it was not deleted
  const stuck = fakeGitHub({ fail: (m) => m === 'DELETE' });
  stuck.files['results/r1.json'] = g.files['results/r1.json'];
  const got = await fetchRender(id, reply, { token, repo, fetchFn: stuck.fetch });
  assert.equal(got.deleted, false);
  assert.ok(got.files['turn.mp4']);
});

test('studio: a failed render is deleted from GitHub and says why', async () => {
  const g = fakeGitHub();
  g.files['results/x.json'] = { content: Buffer.from(JSON.stringify({ error: 'the render could not be made (ValueError)' })).toString('base64'), sha: 'e'.repeat(40) };
  await assert.rejects(fetchRender('x', await newKeyPair(), { token, repo, fetchFn: g.fetch }), (e) => e.failed === true && /could not be made/.test(e.message));
  assert.ok(!g.files['results/x.json'], 'the failed render is deleted too');
});

test('studio: the key is pinned: a studio.pub changed elsewhere is refused', async () => {
  const g = fakeGitHub(), a = { token, repo, fetchFn: g.fetch }, k1 = await makeStudioKey(), k2 = await makeStudioKey();
  await publishStudioKey(k1.publicRaw, a);
  assert.deepEqual([...await studioKey({ ...a, pinned: url64(k1.publicRaw) })], [...k1.publicRaw]);
  await publishStudioKey(k2.publicRaw, a);
  await assert.rejects(studioKey({ ...a, pinned: url64(k1.publicRaw) }), /The studio key on GitHub changed/);
});

test('studio: failures say what failed, never what was sent', async () => {
  const k = await makeStudioKey(), photos = [1, 2, 3].map(() => new Uint8Array([1]));
  const down = fakeGitHub({ fail: (m, p) => p === '/contents/requests/r.json' });
  await assert.rejects(submitRender(photos, {}, { studioRaw: k.publicRaw, token, repo, fetchFn: down.fetch, id: 'r' }), /sending the render failed \(GitHub 500\)/);
  const g = fakeGitHub();
  g.files['studio.pub'] = { content: Buffer.from('AAAA').toString('base64'), sha: '1' };
  await assert.rejects(studioKey({ token, repo, fetchFn: g.fetch }), /not a key/);
  g.files['results/x.json'] = { content: Buffer.from(JSON.stringify({ error: 'the render could not be made (ValueError)' })).toString('base64'), sha: 'e'.repeat(40) };
  const noRepo = fakeGitHub({ fail: (m, p) => p === '' });
  await assert.rejects(publishStudioKey(k.publicRaw, { token, repo, fetchFn: noRepo.fetch }), /reading the repository failed/);
});

test('studio: the job\'s pack is what the app unpacks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  writeFileSync(join(dir, 'side.png'), 'side'); writeFileSync(join(dir, 'front.png'), 'front'); writeFileSync(join(dir, 'other.txt'), 'not sent');
  const hex = execFileSync('python3', ['-c', 'import sys; sys.path.insert(0, "scripts/studio"); import job; print(job.pack(sys.argv[1]).hex())', dir], { encoding: 'utf8' }).trim();
  const files = unpackFiles(Uint8Array.from(Buffer.from(hex, 'hex')));
  assert.deepEqual(Object.keys(files), ['front.png', 'side.png'], 'in the job\'s order, only the render\'s files');
  assert.equal(new TextDecoder().decode(files['side.png']), 'side');
});
