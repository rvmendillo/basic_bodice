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

// The way there and back (story 10.7, 10.15): a fake GitHub, the app's side (js/studio.js) and the job's (job.py pack, seal.py).
import { makeStudioKey, publishStudioKey, setUpStudio, studioKey, studioState, keyTrouble, safetyCode, newRender, submitRender, resendRender, forgetRender, fetchRender, openRender, unpackFiles, renderProgress, progressWords, USUAL, BRANCH } from '../js/studio.js';
import { sealedBox, boxOf } from '../js/sealedbox.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const T = Date.parse('2026-12-27T10:39:00Z'), iso = (min) => new Date(T + min * 60000).toISOString();
/** `mayNot`: paths this token is refused. `github`: GitHub's own key pair for the repository's secrets. */
function fakeGitHub({ fail = null, mayNot = [], github = null } = {}) {
  const g = { files: {}, refs: { main: 'a'.repeat(40) }, calls: [], secret: null, clock: 0, runs: [], steps: [] };
  g.fetch = async (url, init = {}) => {
    const u = new URL(url), path = u.pathname.replace('/repos/me/app', ''), m = init.method ?? 'GET', body = init.body && JSON.parse(init.body);
    g.calls.push({ m, path, auth: init.headers.Authorization, branch: body?.branch, message: body?.message });
    const res = (status, b = {}) => ({ ok: status < 300, status, json: async () => b });
    if (fail && fail(m, path)) return res(500);
    if (mayNot.some((x) => path.startsWith(x))) return res(403);
    if (path === '') return res(200, { default_branch: 'main' });
    if (path === '/actions/secrets/public-key') return github ? res(200, { key: Buffer.from(github.publicRaw).toString('base64'), key_id: '568250167242549743' }) : res(404);
    if (path === '/actions/secrets/STUDIO_KEY') {
      if (m === 'PUT') { const had = g.secret; g.secret = { ...body, updated_at: iso(g.clock) }; return res(had ? 204 : 201); }
      return g.secret ? res(200, { name: 'STUDIO_KEY', updated_at: g.secret.updated_at }) : res(404);
    }
    if (path === '/commits') return res(200, g.files['studio.pub'] ? [{ commit: { committer: { date: g.files['studio.pub'].at } } }] : []);
    if (path.startsWith('/actions/workflows/')) return res(200, { workflow_runs: g.runs });
    if (path.startsWith('/actions/runs/')) return g.steps ? res(200, { jobs: [{ steps: g.steps }] }) : res(404);
    if (path.startsWith('/git/ref/heads/')) { const b = decodeURIComponent(path.slice(15)); return g.refs[b] ? res(200, { object: { sha: g.refs[b] } }) : res(404); }
    if (path === '/git/refs') { g.refs[body.ref.slice(11)] = body.sha; return res(201); }
    if (path.startsWith('/git/blobs/')) { const f = Object.values(g.files).find((x) => x.sha === path.slice(11)); return f ? res(200, { content: f.content }) : res(404); }
    const file = path.slice(10);
    if (m === 'GET') return g.files[file] ? res(200, { sha: g.files[file].sha, content: g.files[file].content }) : res(404);
    if (m === 'DELETE') { delete g.files[file]; return res(200); }
    g.files[file] = { content: body.content, sha: `${g.calls.length}`.padStart(40, '0'), branch: body.branch, had: body.sha, at: iso(g.clock) };
    return res(201, { commit: { committer: { date: iso(g.clock) } } });
  };
  return g;
}
const repo = { owner: 'me', repo: 'app' }, token = 'github_pat_madeup';
const answer = (error) => ({ content: Buffer.from(JSON.stringify({ error })).toString('base64'), sha: 'e'.repeat(40) });

test('studio: send, the job renders, fetch: sealed both ways, opened only here, deleted once fetched', async () => {
  const g = fakeGitHub(), a = { token, repo, fetchFn: g.fetch };
  assert.equal(await studioKey(a), null, 'not set up yet');
  const k = await makeStudioKey();
  await publishStudioKey(k.publicRaw, a);
  await publishStudioKey(k.publicRaw, a); // again: replaces it (with the old file's sha)
  assert.equal(g.files['studio.pub'].branch, 'main');
  assert.ok(g.files['studio.pub'].had, 'the second publish names the file it replaces');
  assert.deepEqual([...await studioKey(a)], [...k.publicRaw]);
  const photos = [1, 2, 3].map((n) => new Uint8Array([0xff, 0xd8, 0xff, n])), { id, reply } = await newRender();
  g.clock = 5;
  assert.equal(await submitRender(photos, { sex: 'female' }, { studioRaw: k.publicRaw, ...a, id, reply }), T + 5 * 60000, 'when GitHub got it, by GitHub\'s clock');
  assert.ok(g.refs[BRANCH], 'the studio branch is made from the default branch');
  assert.equal(g.files[`requests/${id}.json`].branch, BRANCH);
  assert.ok(g.calls.every((c) => c.auth === `Bearer ${token}`));
  await submitRender(photos, {}, { studioRaw: k.publicRaw, ...a, ...await newRender() }); // the branch is there now: not made again
  assert.equal(g.calls.filter((c) => c.path === '/git/refs').length, 1);
  assert.equal(await fetchRender(id, reply, a), null, 'not rendered yet');
  // the job, with the secret as STUDIO_KEY: opens the request, checks it, seals a render back
  const dir = mkdtempSync(join(tmpdir(), 'studio-')), path = `results/${id}.json`;
  writeFileSync(join(dir, 'front.png'), 'png!'); writeFileSync(join(dir, 'turn.mp4'), 'mp4!');
  const reqText = Buffer.from(g.files[`requests/${id}.json`].content, 'base64').toString();
  const sealed = execFileSync('python3', ['-c', `import sys, os; sys.path.insert(0, 'scripts/studio'); from seal import *; import job
look, reply, photos = unpack_request(open_(sys.stdin.read(), private_from_b64(os.environ['K']), 'request'))
assert look == {'sex': 'female'} and [p[3] for p in photos] == [1, 2, 3]
print(seal(reply, job.pack(sys.argv[1]), 'result'))`, dir], { input: reqText, encoding: 'utf8', env: { ...process.env, K: k.secret } }).trim();
  g.files[path] = { content: Buffer.from(sealed).toString('base64'), sha: 'f'.repeat(40) };
  const got = await fetchRender(id, reply, a);
  assert.ok(got.deleted);
  assert.deepEqual(Object.keys(got.files), ['front.png', 'turn.mp4']);
  assert.equal(new TextDecoder().decode(got.files['turn.mp4']), 'mp4!');
  assert.ok(!g.files[path], 'deleted from GitHub once fetched');
  assert.deepEqual(Object.keys(await openRender(got.sealed, reply)), ['front.png', 'turn.mp4'], 'what the phone keeps is the sealed one, and it opens again');
  const other = await newKeyPair();
  g.files[path] = { content: Buffer.from(sealed).toString('base64'), sha: 'f'.repeat(40) };
  await assert.rejects(fetchRender(id, other, { ...a, remove: false }), /not made for this phone/, 'another key cannot open it');
  assert.ok(g.files[path], 'and it is left there');
  // the delete refused by GitHub: the render still comes, and says it was not deleted
  const stuck = fakeGitHub({ fail: (m) => m === 'DELETE' });
  stuck.files[path] = g.files[path];
  const kept = await fetchRender(id, reply, { token, repo, fetchFn: stuck.fetch });
  assert.equal(kept.deleted, false);
  assert.ok(kept.files['turn.mp4']);
});

test('studio: a failed render is deleted from GitHub and says why', async () => {
  const g = fakeGitHub();
  g.files['results/x.json'] = answer('no face could be read in those photos.');
  await assert.rejects(fetchRender('x', await newKeyPair(), { token, repo, fetchFn: g.fetch }), (e) => e.failed === true && e.message === 'The studio could not make your render: no face could be read in those photos.');
  assert.ok(!g.files['results/x.json'], 'the failed render is deleted too');
});

test('sealed box: the same bytes as libsodium, and only GitHub\'s key opens it (story 10.15)', async () => {
  // made with libsodium (PyNaCl 1.6): recipient 01..20, one-time key 21..40
  const un = (s) => new Uint8Array(Buffer.from(s, 'base64')), pk = un('B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9/AsrhtHHw='), epk = un('WGmv9FBUlzLLqu1eXfmzCm2jHLDldCutWtShp2jxpns=');
  const key = (d, x) => crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'X25519', d: url64(d), x: url64(x) }, { name: 'X25519' }, false, ['deriveBits']);
  const eph = { publicKey: await crypto.subtle.importKey('raw', epk, { name: 'X25519' }, true, []), privateKey: await key(Uint8Array.from({ length: 32 }, (_, i) => 33 + i), epk) };
  const message = new TextEncoder().encode('made-up secret: 43 characters, like a key...');
  assert.equal(Buffer.from(await sealedBox(message, pk, eph)).toString('base64'), 'WGmv9FBUlzLLqu1eXfmzCm2jHLDldCutWtShp2jxpnszZ8oY3NIhFSNcumlPbak5L7n6bq0rPFcbsZmfSbn+a2EWtl2CdVSkpNCx1RgG4Enlg/nPw8AiL7O6VEM=');
  const box = await sealedBox(message, pk), mine = await key(Uint8Array.from({ length: 32 }, (_, i) => 1 + i), pk);
  assert.notDeepEqual([...box.subarray(0, 32)], [...epk], 'a new one-time key each time');
  assert.deepEqual([...await openBox(box, mine, pk)], [...message]);
  box[40] ^= 1; await assert.rejects(openBox(box, mine, pk), 'a changed box does not open');
});
/** As GitHub opens a sealed box, with its own private key. */
async function openBox(box, privateKey, publicRaw) {
  const epk = box.slice(0, 32), shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'X25519', public: await crypto.subtle.importKey('raw', epk, { name: 'X25519' }, false, []) }, privateKey, 256));
  return boxOf(shared, epk, publicRaw).decrypt(box.slice(32));
}

test('studio: set up in one go: the public half published, the secret saved in GitHub, nothing to copy', async () => {
  const github = await newKeyPair(), g = fakeGitHub({ github }), a = { token, repo, fetchFn: g.fetch };
  assert.deepEqual(await studioState(a), { raw: null }); assert.match(keyTrouble({ raw: null }), /not set up yet/);
  const k = await setUpStudio(a);
  assert.equal(k.secret, null, 'saved: nothing to show');
  assert.equal(g.secret.key_id, '568250167242549743');
  const secret = new TextDecoder().decode(await openBox(from64(g.secret.encrypted_value), github.privateKey, github.publicRaw));
  assert.equal(py(`import os\nprint(url64(raw(private_from_b64('${secret}').public_key())))`), url64(k.publicRaw), 'GitHub gets the private half of the key published');
  assert.ok(!JSON.stringify(g.files).includes(secret) && !JSON.stringify(g.calls).includes(secret), 'and nowhere else');
  const published = g.calls.findIndex((c) => c.m === 'PUT' && c.path === '/contents/studio.pub');
  assert.ok(published >= 0 && published < g.calls.findIndex((c) => c.m === 'PUT' && c.path === '/actions/secrets/STUDIO_KEY'), 'published first: cut short here, the key is newer than its secret, and it shows');
  assert.match(g.calls[published].message, /\[skip ci\]/, 'no test run and no deploy for it');
  const st = await studioState(a); assert.deepEqual([st.made, st.saved], [T, T]); assert.equal(keyTrouble(st), null);
  g.clock = 14; await publishStudioKey((await makeStudioKey()).publicRaw, a); // a key made again, its secret not saved
  assert.match(keyTrouble(await studioState(a)), /newer key than the secret/);
  g.secret = null; assert.match(keyTrouble(await studioState(a)), /its secret is not saved/);
});

test('studio: a token that may not save secrets gets the secret to paste; other failures say what to do', async () => {
  const github = await newKeyPair(), at = async (o) => { const g = fakeGitHub(o); return { g, a: { token, repo, fetchFn: g.fetch } }; };
  for (const mayNot of [['/actions/secrets'], ['/actions/secrets/STUDIO_KEY']]) { // may not even ask for GitHub's key; may ask, not save
    const { g, a } = await at({ github, mayNot }), k = await setUpStudio(a);
    assert.match(k.secret, /^[A-Za-z0-9_-]{43}$/); assert.ok(g.files['studio.pub']);
    const st = await studioState(a); assert.equal(st.saved, undefined); assert.equal(keyTrouble(st), null, 'not known: photos may go, and the job says it if the secret is wrong');
  }
  const { a } = await at({ github, fail: (m, p) => m === 'PUT' && p.startsWith('/actions/secrets') });
  await assert.rejects(setUpStudio(a), /saving the secret failed \(GitHub 500\)\. Tap Set up the studio again/);
  assert.match(keyTrouble(await studioState(a)), /its secret is not saved/);
  const noDate = await at({ github, fail: (m, p) => p === '/commits' });
  await setUpStudio(noDate.a); assert.equal(keyTrouble(await studioState(noDate.a)), null);
  assert.equal(await safetyCode(new Uint8Array(32)), await safetyCode(new Uint8Array(32))); assert.match(await safetyCode((await makeStudioKey()).publicRaw), /^\d{3} \d{3}$/);
});

test('studio: Try again sends the same sealed photos for a new job; Forget takes them off GitHub', async () => {
  const g = fakeGitHub(), a = { token, repo, fetchFn: g.fetch }, k = await makeStudioKey(), own = await newRender(), path = `requests/${own.id}.json`;
  await submitRender([1, 2, 3].map((n) => new Uint8Array([n])), {}, { studioRaw: k.publicRaw, ...a, ...own });
  const was = Buffer.from(g.files[path].content, 'base64').toString();
  g.clock = 70;
  assert.equal(await resendRender(own.id, a), T + 70 * 60000);
  const now = Buffer.from(g.files[path].content, 'base64').toString();
  assert.notEqual(now, was, 'a change, so GitHub starts the job'); assert.equal(now.trim(), was, 'the same seal');
  assert.equal(g.files[path].branch, BRANCH); assert.ok(!/skip ci/.test(g.calls.at(-1).message));
  assert.equal(py(`import os\nlook, reply, photos = unpack_request(open_(sys.stdin.read(), private_from_b64('${k.secret}'), 'request'))\nprint(len(photos))`, now), '3', 'the job still opens it');
  g.files[`results/${own.id}.json`] = answer('late');
  assert.equal(await forgetRender(own.id, a), true); assert.deepEqual(Object.keys(g.files), [], 'the photos and the pictures are gone');
  assert.match(g.calls.at(-1).message, /\[skip ci\]/, 'taking the photos away starts no job');
  assert.equal(await forgetRender(own.id, a), true, 'nothing there any more');
  assert.equal(await resendRender(own.id, a), null, 'the photos are gone: choose them again');
  for (const fail of [(m) => m === 'DELETE', (m, p) => p.startsWith('/contents/requests')]) {
    const f = fakeGitHub({ fail }); f.files[path] = answer('x');
    assert.equal(await forgetRender(own.id, { token, repo, fetchFn: f.fetch }), false, 'not taken away: said');
  }
});

test('studio: the job\'s progress in words, and a job that stopped is named (story 10.15)', async () => {
  const g = fakeGitHub(), a = { token, repo, fetchFn: g.fetch, since: T }, all = USUAL.tools + USUAL.pictures;
  const words = async (min) => progressWords(await renderProgress(a), T, T + min * 60000);
  assert.equal(await renderProgress(a), null, 'no job yet');
  g.runs = [{ id: 1, status: 'completed', conclusion: 'cancelled', created_at: iso(-200) }]; // an earlier render's
  let w = await words(1); assert.match(w.words, /^Sent 1 minute ago\. Waiting for GitHub/); assert.deepEqual([w.part, w.stopped], [0, false]);
  assert.match((await words(0)).words, /^Sent just now\./);
  const run = (o) => { g.runs = [{ id: 7, created_at: iso(0), run_started_at: iso(0), updated_at: iso(1), ...o }]; };
  const step = (name, status, conclusion = null, at = 0) => ({ name, status, conclusion, started_at: iso(at) });
  run({ status: 'in_progress' }); g.steps = [step('Set up job', 'completed', 'success'), step('Tools (Chromium …)', 'in_progress')];
  w = await words(1); assert.equal(w.words, `Getting the tools ready, then the pictures: about ${all} minutes in all.`); assert.ok(w.part > 0 && w.part < 0.1);
  g.steps = [step('Set up job', 'completed', 'success'), step('Test render (the avatar\'s own face, quick)', 'completed', 'skipped'), step('Render', 'in_progress', null, 2)];
  w = await words(8); assert.equal(w.words, `Making the pictures: 6 of about ${USUAL.pictures} minutes.`); assert.ok(w.part > 0.3 && w.part < 0.5);
  w = await words(40); assert.match(w.words, /^Making the pictures: 38 minutes so far, longer than usual/); assert.equal(w.part, 0.97, 'the bar does not say done before it is');
  g.steps = [step('Render', 'completed', 'success', 2), step('Leave the renders, delete the requests', 'in_progress', null, 20)];
  w = await words(20); assert.deepEqual(w, { words: 'Your render is made and is being saved.', part: 1, stopped: false });
  run({ status: 'completed', conclusion: 'success', updated_at: iso(20) });
  assert.equal((await words(21)).words, 'Your render is made and is being saved.');
  w = await words(40); assert.deepEqual(w, { words: 'The studio ended without leaving your render.', part: null, stopped: true });
  // stopped: GitHub's time limit, a failed step, no secret
  g.steps = [step('Set up job', 'completed', 'success'), step('Render', 'completed', 'cancelled', 2), step('Leave the renders, delete the requests', 'completed', 'skipped'), step('Complete job', 'completed', 'success')];
  for (const conclusion of ['cancelled', 'timed_out', 'failure']) { run({ status: 'completed', conclusion }); w = await words(61); assert.deepEqual(w, { words: 'The studio stopped while making the pictures, so your render was not made.', part: null, stopped: true }, conclusion); }
  g.steps = [step('Tools (Chromium …)', 'completed', 'failure')]; assert.match((await words(3)).words, /stopped while getting its tools ready/);
  g.steps = [step('The studio key is set', 'completed', 'failure')]; assert.match((await words(3)).words, /its secret is not saved in GitHub/);
  g.steps = null; run({ status: 'completed', conclusion: 'cancelled', updated_at: undefined }); w = await words(3); assert.ok(w.stopped, 'the steps cannot be read: still named as stopped');
  // a token that may not read the jobs: the usual time, then the truth
  const blind = await renderProgress({ token, repo, fetchFn: fakeGitHub({ mayNot: ['/actions'] }).fetch }); assert.equal(blind, null);
  w = progressWords(null, T, T + 5 * 60000); assert.match(w.words, new RegExp(`Sent 5 minutes ago\\. Your render takes about ${all} minutes\\. To see each step`)); assert.deepEqual([w.part, w.stopped], [null, false]);
  assert.ok(progressWords(null, T, T + 80 * 60000).stopped); assert.ok(progressWords({ status: 'queued', step: '' }, T, T + 80 * 60000).stopped);
  assert.match(progressWords(null, T, T - 5 * 60000).words, /^Sent just now/, 'a phone whose clock is behind');
});

test('studio: failures say what failed, never what was sent', async () => {
  const k = await makeStudioKey(), photos = [1, 2, 3].map(() => new Uint8Array([1])), own = await newRender();
  const down = fakeGitHub({ fail: (m, p) => p === `/contents/requests/${own.id}.json` });
  await assert.rejects(submitRender(photos, {}, { studioRaw: k.publicRaw, token, repo, fetchFn: down.fetch, ...own }), /sending the photos failed \(GitHub 500\)/);
  await assert.rejects(resendRender(own.id, { token, repo, fetchFn: down.fetch }), /reading the photos sent failed \(GitHub 500\)/);
  await assert.rejects(studioKey({ token, repo, fetchFn: async () => { throw new TypeError('Load failed'); } }), /GitHub could not be reached\. Check the connection/, 'a browser\'s own words mean nothing to a person');
  const g = fakeGitHub();
  g.files['studio.pub'] = { content: Buffer.from('AAAA').toString('base64'), sha: '1' };
  await assert.rejects(studioKey({ token, repo, fetchFn: g.fetch }), /not a key/);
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
