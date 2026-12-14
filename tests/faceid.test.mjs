// Face ID helpers that run without a browser: the key wrapping, the saved list, and the availability check.
// The passkey flow itself (create, sign in, PRF) runs in the browser tests with a virtual authenticator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeJSON } from '../js/store.js';
import { FACEID_KEY, listFaceIds, removeFaceId, faceIdAvailable, wrapKey, unwrapKey } from '../js/faceid.js';

test('faceid: the vault key wrapped with a passkey secret comes back only with that secret', async () => {
  const prf = crypto.getRandomValues(new Uint8Array(32)), key = crypto.getRandomValues(new Uint8Array(32));
  const w = await wrapKey(prf, key);
  assert.deepEqual(await unwrapKey(prf, w), key);
  await assert.rejects(unwrapKey(crypto.getRandomValues(new Uint8Array(32)), w));
  assert.notEqual((await wrapKey(prf, key)).iv, w.iv, 'a fresh IV each time');
});

test('faceid: the saved list keeps only whole entries; remove drops one', () => {
  const e = (id) => ({ id, name: `n${id}`, vault: 'v', iv: 'i', wrapped: 'w' });
  writeJSON(FACEID_KEY, [e('a'), e('b'), null, { id: 'c' }, { ...e('d'), name: '' }, 'x']);
  assert.deepEqual(listFaceIds().map((x) => x.id), ['a', 'b']);
  removeFaceId('a');
  assert.deepEqual(listFaceIds().map((x) => x.id), ['b']);
  writeJSON(FACEID_KEY, { not: 'a list' });
  assert.deepEqual(listFaceIds(), []);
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
  } finally {
    if (had) globalThis.PublicKeyCredential = had; else delete globalThis.PublicKeyCredential;
  }
});
