import test from 'node:test';
import assert from 'node:assert/strict';
import { toBase32, fromBase32, newTotpSecret, totpCode, matchStep, checkCode, otpauthURI, STEP } from '../js/totp.js';
import { enrollCode, codeShare } from '../js/codeserver.js';
import worker, { ORIGINS } from '../worker/notes-2fa.js';

const RFC = toBase32(new TextEncoder().encode('12345678901234567890')); // RFC 6238 appendix B, SHA-1 seed

test('totp: base32 round trip, spaces and case ignored, bad characters refused', () => {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  assert.deepEqual(fromBase32(toBase32(bytes)), bytes);
  assert.equal(toBase32(new TextEncoder().encode('f')), 'MY');
  assert.deepEqual(fromBase32('my======'), new TextEncoder().encode('f'));
  assert.deepEqual(fromBase32('GEZD GNBV'), fromBase32('GEZDGNBV'));
  assert.throws(() => fromBase32('ABC1'), /Not a valid authenticator key/);
  assert.match(newTotpSecret(), /^[A-Z2-7]{32}$/);
});

test('totp: RFC 6238 test vectors (last 6 digits)', async () => {
  for (const [t, want] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']]) {
    assert.equal(await totpCode(RFC, Math.floor(t / STEP)), want, String(t));
  }
  assert.match(await totpCode(RFC), /^\d{6}$/);
});

test('totp: a code matches its step and one either side, nothing else', async () => {
  const now = 1234567890_000, step = Math.floor(now / 1000 / STEP);
  assert.equal(await matchStep(RFC, '005924', now), step);
  assert.equal(await matchStep(RFC, await totpCode(RFC, step - 1), now), step - 1);
  assert.equal(await matchStep(RFC, await totpCode(RFC, step + 1), now), step + 1);
  assert.equal(await matchStep(RFC, await totpCode(RFC, step + 2), now), -1);
  assert.equal(await matchStep(RFC, '005 924', now), step, 'spaces are ignored');
  assert.equal(await matchStep(RFC, '12345', now), -1);
  assert.equal(await checkCode(RFC, 'abcdef', now), false);
  assert.equal(await checkCode(RFC, '005924', now), true);
});

test('totp: the otpauth link names the issuer and the entry', () => {
  assert.equal(otpauthURI('Ana phone', 'ABCD'),
    'otpauth://totp/Basic%20Bodice%20Block%3AAna%20phone?secret=ABCD&issuer=Basic%20Bodice%20Block&algorithm=SHA1&digits=6&period=30');
});

/** The Worker with an in-memory KV. */
function server(token = 'setup-token') {
  const kv = new Map();
  const env = { ENROLL_TOKEN: token, NOTES2FA: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
  const call = (path, body, { now, method = 'POST', origin = ORIGINS[0] } = {}) => worker.fetch(new Request(`https://w.example${path}`, {
    method, headers: { 'content-type': 'application/json', origin }, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  }), env, {}, now);
  return { kv, env, call };
}

test('worker: enroll needs the setup token; a live code gives the share once; wrong codes are limited', async () => {
  const { call, kv, env } = server();
  assert.equal((await call('/enroll', { token: 'nope' })).status, 403);
  const r = await call('/enroll', { token: 'setup-token', label: 'Ana' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), ORIGINS[0]);
  const reply = await r.text();
  const { id, otpauth, secret } = JSON.parse(reply);
  assert.match(otpauth, /^otpauth:\/\/totp\/Basic%20Bodice%20Block%3AAna\?secret=/);
  assert.ok(!reply.includes(JSON.parse(kv.get(`e:${id}`)).share), 'the share is not in the enroll reply');
  const now = Date.now(), code = await totpCode(secret, Math.floor(now / 1000 / STEP));
  const ok = await call('/share', { id, code }, { now });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).share, JSON.parse(kv.get(`e:${id}`)).share);
  assert.equal((await call('/share', { id, code }, { now })).status, 409, 'a code works once');
  assert.equal((await call('/share', { id: 'nope', code }, { now })).status, 404);
  assert.equal((await call('/share', { id, code: '12a' }, { now })).status, 400);
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await call('/share', { id, code: wrong }, { now })).status, 401);
  const next = await totpCode(secret, Math.floor(now / 1000 / STEP) + 1);
  assert.equal((await call('/share', { id, code: next }, { now })).status, 429, 'locked after 5 wrong codes');
  assert.equal((await call('/share', { id, code: next }, { now: now + 16 * 60_000 })).status, 401, 'the limit resets after 15 minutes (that code is old by then)');
  delete env.ENROLL_TOKEN;
  assert.equal((await call('/enroll', { token: undefined })).status, 403, 'no token set: no enrolling');
});

test('worker: CORS only for the app, preflight, unknown paths, bad JSON', async () => {
  const { call } = server();
  const pre = await call('/share', null, { method: 'OPTIONS' });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-methods'), 'POST');
  assert.equal((await call('/share', {}, { origin: 'https://evil.example' })).headers.get('access-control-allow-origin'), null);
  assert.equal((await call('/other', {})).status, 404);
  assert.equal((await call('/share', null, { method: 'GET' })).status, 404);
  assert.equal((await call('/share/', 'not json')).status, 400);
});

test('codeserver: enroll and share through fetch; errors in words', async () => {
  const { call } = server();
  const had = globalThis.fetch;
  globalThis.fetch = (url, init) => call(new URL(url).pathname, JSON.parse(init.body));
  try {
    const e = await enrollCode('https://w.example', 'setup-token', 'Ana');
    const share = await codeShare('https://w.example/', e.id, ` ${await totpCode(e.secret)} `);
    assert.equal(share.length, 32);
    await assert.rejects(enrollCode('https://w.example', 'bad'), /Wrong setup token/);
    await assert.rejects(codeShare('https://w.example', e.id, '1'), /Enter the 6-digit code/);
    globalThis.fetch = async () => new Response('{"share":"AAAA"}');
    await assert.rejects(codeShare('https://w.example', 'x', '123456'), /damaged answer/);
    globalThis.fetch = async () => new Response('', { status: 500 });
    await assert.rejects(codeShare('https://w.example', 'x', '123456'), /error 500/);
    globalThis.fetch = async () => { throw new TypeError('offline'); };
    await assert.rejects(codeShare('https://w.example', 'x', '123456'), /Could not reach the code server/);
  } finally { globalThis.fetch = had; }
});

test('tag: a new tag link opens the data key; a PIN tag needs its PIN; unknown or damaged tags are refused', async () => {
  const { newTag, readTagHash, unlockWithTag, webNfc } = await import('../js/tag.js');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const a = await newTag('Desk tag', key, 'https://x.example/app/#pattern');
  assert.match(a.url, /^https:\/\/x\.example\/app\/#tag=[A-Za-z0-9_-]{12}\.[A-Za-z0-9_-]{43}$/);
  const read = readTagHash(new URL(a.url).hash);
  assert.equal(read.id, a.recipient.id);
  assert.deepEqual((await unlockWithTag([a.recipient], read)).key, key);
  assert.equal(readTagHash('#pattern'), null);
  assert.equal(readTagHash(undefined), null);
  await assert.rejects(unlockWithTag([], read), /not \(or no longer\) approved/);
  const bad = { ...read, secret: new Uint8Array(32) };
  await assert.rejects(unlockWithTag([a.recipient], bad), /did not open the notes/);
  const p = await newTag('Pin tag', key, 'https://x.example/', { pin: '246813' });
  const pr = readTagHash(new URL(p.url).hash);
  await assert.rejects(unlockWithTag([p.recipient], pr), /also needs its PIN/);
  await assert.rejects(unlockWithTag([p.recipient], pr, '000000'), /Wrong PIN/);
  assert.deepEqual((await unlockWithTag([p.recipient], pr, '246813')).key, key);
  assert.equal(webNfc(), false);
  await assert.rejects(newTag('Short', key, 'https://x.example/', { pin: '1234' }), /at least 6 characters/);
});

test('tag: Web NFC write and scan (Android Chrome), with a fake reader', async () => {
  const { newTag, writeTag, scanTag, webNfc } = await import('../js/tag.js');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const { url } = await newTag('T', key, 'https://x.example/');
  const written = [];
  let records = [];
  globalThis.NDEFReader = class { async write(m) { written.push(m); } async scan() { queueMicrotask(() => this.onreading({ message: { records } })); } };
  try {
    assert.equal(webNfc(), true);
    await writeTag(url);
    assert.deepEqual(written, [{ records: [{ recordType: 'url', data: url }] }]);
    records = [{ recordType: 'text', data: new Uint8Array() }, { recordType: 'url', data: new TextEncoder().encode(url) }];
    assert.equal((await scanTag()).id, new URL(url).hash.slice(5, 17));
    records = [{ recordType: 'url', data: new TextEncoder().encode('https://x.example/#pattern') }];
    await assert.rejects(scanTag(), /no notes key/);
    globalThis.NDEFReader = class { async scan() { throw new Error('NFC is off'); } };
    await assert.rejects(scanTag(), /NFC is off/);
  } finally { delete globalThis.NDEFReader; }
});

test('worker: hardening: security headers, body limit, bad ids, setup-token lockout per address', async () => {
  const { call, kv } = server();
  const r = await call('/share', { id: 'not-a-uuid', code: '123456' });
  assert.equal(r.status, 404);
  for (const [h, v] of [['x-content-type-options', 'nosniff'], ['cache-control', 'no-store'], ['referrer-policy', 'no-referrer']]) assert.equal(r.headers.get(h), v);
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal((await call('/share', 'x'.repeat(3000))).status, 413);
  assert.equal((await call('/share', 'null')).status, 400);
  for (let i = 0; i < 10; i++) assert.equal((await call('/enroll', { token: 'nope' })).status, 403);
  assert.equal((await call('/enroll', { token: 'setup-token' })).status, 429, 'locked out after 10 wrong tokens, even with the right one');
  const later = Date.now() + 61 * 60_000;
  const ok = await call('/enroll', { token: 'setup-token', label: 'a:b\u0007c' }, { now: later });
  assert.equal(ok.status, 200, 'the lockout ends after an hour');
  assert.match((await ok.json()).otpauth, /Block%3Aa%20b%20c\?/, 'colons and control characters are stripped from the label');
  assert.ok([...kv.keys()].some((k) => k.startsWith('t:')));
});

test('trusted types: one default policy; HTML passes, only same-origin script URLs, never script text', async () => {
  const { installPolicy } = await import('../js/tt.js');
  assert.equal(installPolicy(undefined), null, 'no Trusted Types: nothing to do');
  let made = null;
  const tt = { createPolicy: (name, rules) => (made = { name, ...rules }) };
  installPolicy(tt, 'https://app.example');
  assert.equal(made.name, 'default');
  assert.equal(made.createHTML('<b>x</b>'), '<b>x</b>');
  assert.equal(made.createScriptURL('https://app.example/sw.js'), 'https://app.example/sw.js');
  assert.throws(() => made.createScriptURL('https://evil.example/x.js'), /Blocked script from https:\/\/evil\.example/);
  assert.throws(() => made.createScript('alert(1)'), /Blocked inline script/);
  assert.equal(installPolicy({ ...tt, defaultPolicy: {} }), null, 'never a second default policy');
});

test('tag: PIN optional: opens with no PIN, still checks a typed PIN; altForTag wraps from the tag alone', async () => {
  const { newTag, readTagHash, unlockWithTag, altForTag } = await import('../js/tag.js');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const t = await newTag('Opt', key, 'https://x.example/', { pin: '246813', pinOptional: true });
  const read = readTagHash(new URL(t.url).hash);
  assert.deepEqual((await unlockWithTag([t.recipient], read)).key, key, 'no PIN');
  assert.deepEqual((await unlockWithTag([t.recipient], read, '246813')).key, key, 'with the PIN');
  await assert.rejects(unlockWithTag([t.recipient], read, '000000'), /Wrong PIN/);
  const alt = await altForTag(read, key);
  const p = await newTag('Pin', key, 'https://x.example/', { pin: '246813' });
  const pr = readTagHash(new URL(p.url).hash);
  const withAlt = { ...p.recipient, alt: await altForTag(pr, key) };
  assert.deepEqual((await unlockWithTag([withAlt], pr)).key, key);
  assert.ok(alt.iv && alt.wrapped);
});
