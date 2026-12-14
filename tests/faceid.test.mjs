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
