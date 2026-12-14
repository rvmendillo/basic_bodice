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
