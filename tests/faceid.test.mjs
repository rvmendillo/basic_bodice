// Face ID helpers that run without a browser: the key wrapping and the availability check.
// The passkey flow itself (create, sign in, PRF) runs in the browser tests with a virtual authenticator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceIdAvailable, wrapKey, unwrapKey } from '../js/faceid.js';

test('faceid: the vault key wrapped with a passkey secret comes back only with that secret', async () => {
  const prf = crypto.getRandomValues(new Uint8Array(32)), key = crypto.getRandomValues(new Uint8Array(32));
  const w = await wrapKey(prf, key);
  assert.deepEqual(await unwrapKey(prf, w), key);
  await assert.rejects(unwrapKey(crypto.getRandomValues(new Uint8Array(32)), w));
  assert.notEqual((await wrapKey(prf, key)).iv, w.iv, 'a fresh IV each time');
});

test('faceid: not available without passkeys, or when the check fails', async () => {
  const had = globalThis.PublicKeyCredential;
  try {
    delete globalThis.PublicKeyCredential;
    assert.equal(await faceIdAvailable(), false);
    globalThis.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: async () => { throw new Error('no'); } };
    assert.equal(await faceIdAvailable(), false);
    globalThis.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: async () => true };
    assert.equal(await faceIdAvailable(), true);
    globalThis.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: () => new Promise(() => {}) };
    assert.equal(await faceIdAvailable(), false, 'a check that never settles counts as unavailable');
  } finally {
    if (had) globalThis.PublicKeyCredential = had; else delete globalThis.PublicKeyCredential;
  }
});

test('faceid: with a PIN, both secrets are needed to unwrap', async () => {
  const { pinSecret, ARGON2 } = await import('../js/vault.js');
  const prf = crypto.getRandomValues(new Uint8Array(32)), key = crypto.getRandomValues(new Uint8Array(32));
  const kdf = { name: 'Argon2id', ...ARGON2, m: 64, t: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==' };
  const pin = await pinSecret('4321', kdf);
  const w = await wrapKey(prf, key, pin);
  assert.deepEqual(await unwrapKey(prf, w, pin), key);
  await assert.rejects(unwrapKey(prf, w), 'the passkey alone is not enough');
  await assert.rejects(unwrapKey(prf, w, await pinSecret('0000', kdf)), 'a wrong PIN fails');
});

test('faceid: with a code-server share, the passkey and the share are both needed', async () => {
  const prf = crypto.getRandomValues(new Uint8Array(32)), key = crypto.getRandomValues(new Uint8Array(32)), share = crypto.getRandomValues(new Uint8Array(32));
  const w = await wrapKey(prf, key, undefined, share);
  assert.deepEqual(await unwrapKey(prf, w, undefined, share), key);
  await assert.rejects(unwrapKey(prf, w), 'the passkey alone is not enough');
});

test('registration: a request is read strictly; the approved entry opens only with the new device\'s private key', async () => {
  const { readRequest, approveRequest, REQUEST_PREFIX } = await import('../js/faceid.js');
  const url64 = (s) => Buffer.from(s).toString('base64url');
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const { x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const code = REQUEST_PREFIX + url64(JSON.stringify({ v: 1, id: 'aWQx', name: '  Bea iPhone  ', owner: 'Bea', x, y, at: `${new Date().toISOString().slice(0, 10)}T10:00` }));
  assert.deepEqual(readRequest(code), { id: 'aWQx', name: 'Bea iPhone', owner: 'Bea', x, y, at: new Date().toISOString().slice(0, 10) });
  assert.equal(readRequest(REQUEST_PREFIX + url64(JSON.stringify({ v: 1, id: 'a', x, y }))).name, 'Device');
  for (const bad of ['', 'hello', REQUEST_PREFIX + 'notjson', REQUEST_PREFIX + url64(JSON.stringify({ v: 2, id: 'a', x, y })), REQUEST_PREFIX + url64(JSON.stringify({ v: 1, id: 'a', x: 'short', y }))]) {
    assert.throws(() => readRequest(bad), /not a registration request/, bad.slice(0, 20));
  }
  const key = crypto.getRandomValues(new Uint8Array(32));
  const entry = await approveRequest(code, key);
  assert.equal(entry.owner, 'Bea'); assert.match(entry.registered, /^\d{4}-\d\d-\d\d$/); assert.ok(entry.epk.x && entry.epk.y);
  const epk = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: entry.epk.x, y: entry.epk.y }, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: epk }, pair.privateKey, 256));
  assert.deepEqual(await unwrapKey(bits, entry), key, 'the new device\'s private key opens it');
  const other = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const wrong = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: epk }, other.privateKey, 256));
  await assert.rejects(unwrapKey(wrong, entry), 'any other key does not');
  const noOwner = await approveRequest(REQUEST_PREFIX + url64(JSON.stringify({ v: 1, id: 'b', x, y })), key);
  assert.equal(noOwner.owner, undefined);
});

test('wrapFields: a new wrap with or without a PIN (and an optional-PIN alt); short PINs refused', async () => {
  const { wrapFields } = await import('../js/faceid.js');
  const { pinSecret } = await import('../js/vault.js');
  const secret = crypto.getRandomValues(new Uint8Array(32)), key = crypto.getRandomValues(new Uint8Array(32));
  const plain = await wrapFields(secret, key);
  assert.equal(plain.pin, undefined); assert.deepEqual(await unwrapKey(secret, plain), key);
  const withPin = await wrapFields(secret, key, { pin: '246813', pinOptional: true });
  assert.deepEqual(await unwrapKey(secret, withPin, await pinSecret('246813', withPin.pin)), key);
  assert.deepEqual(await unwrapKey(secret, withPin.alt), key, 'optional: opens without the PIN too');
  await assert.rejects(wrapFields(secret, key, { pin: '12' }), /at least 6 characters/);
});

test('requests expire after 7 days, and their safety code changes if anything in them does (story 10.3)', async () => {
  const { readRequest, requestSafetyCode, REQUEST_PREFIX, REQUEST_LIFE } = await import('../js/faceid.js');
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const { x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const enc = (o) => REQUEST_PREFIX + Buffer.from(JSON.stringify({ v: 1, id: 'aWQx', name: 'Made-up', x, y, ...o })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  assert.equal(REQUEST_LIFE, 7 * 24 * 3600);
  assert.equal(readRequest(enc({ exp: now + 60 })).name, 'Made-up');
  assert.throws(() => readRequest(enc({ exp: now - 1 })), /expired/);
  assert.throws(() => readRequest(enc({ at: '2020-01-01' })), /expired/, 'an older app\'s request: 7 days from its date');
  assert.throws(() => readRequest(enc({ exp: now + 40 * 24 * 3600 })), /not a registration request/, 'never more than 30 days ahead');
  const code = enc({ exp: now + 60 }), sas = await requestSafetyCode(code);
  assert.match(sas, /^\d{3} \d{3}$/);
  assert.equal(await requestSafetyCode(` ${code}\n`), sas, 'the same request, pasted with spaces');
  assert.notEqual(await requestSafetyCode(enc({ exp: now + 60, name: 'Swapped' })), sas, 'a changed name changes the code');
});

test('request v2 (1.46.0): signed, expiring, its name sealed to the approvers; renewed with the same key', async () => {
  const { openRequest, approversKey } = await import('../js/faceid.js');
  const { withApprovers, openApprovers } = await import('../js/vault.js');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const users = JSON.stringify({ v: 4, recipients: [], check: { iv: 'a', data: 'b' }, parts: {} });
  const withA = await withApprovers(users, key);
  assert.equal(await withApprovers(withA, key), withA, 'added once');
  const { apk, ask, ...rest } = JSON.parse(withA);
  assert.deepEqual(rest, JSON.parse(users), 'nothing else in the file changes');
  assert.ok(apk && ask && approversKey(withA));
  assert.equal(await openApprovers(withA, crypto.getRandomValues(new Uint8Array(32))), null, 'another key cannot open it');
  assert.equal(approversKey('not json'), null);
  // a request made in the browser test double (faceid's own tests drive registerDevice); here: the v2 reader on made-up input
  await assert.rejects(openRequest('BBREQ1.' + Buffer.from(JSON.stringify({ v: 2, id: 'a' })).toString('base64url')), /not a registration request/);
});
