import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCK_KEY, LOCK_ERROR, lockRecord, makeLock, openLock, openLocal, sealLocal } from '../js/applock.js';
import { readJSON, writeJSON, protect, unprotect, prime, removeKey } from '../js/store.js';

const FAST = { m: 64, t: 1, p: 1 };

test('app lock: the saved data sealed under K; K opens with the passphrase or the Face ID secret, nothing else', async () => {
  const plain = JSON.stringify({ v: 2, profiles: [{ name: 'Ana' }] });
  await assert.rejects(makeLock(plain, { passphrase: 'short', argon2: FAST }), /at least 8 characters/);
  const prf2 = crypto.getRandomValues(new Uint8Array(32));
  const { record, K } = await makeLock(plain, { passphrase: 'lock-pass-1', face: { id: 'aWQx', prf2 }, argon2: FAST });
  assert.ok(!JSON.stringify(record).includes('Ana'), 'no plain data in the record');
  assert.equal(record.passkey.id, 'aWQx');
  assert.deepEqual(await openLock(record, { passphrase: 'lock-pass-1' }), K);
  assert.deepEqual(await openLock(record, { prf2 }), K);
  await assert.rejects(openLock(record, { passphrase: 'wrong-pass' }), new RegExp(LOCK_ERROR));
  await assert.rejects(openLock(record, { prf2: new Uint8Array(32) }), new RegExp(LOCK_ERROR));
  assert.equal(await openLocal(K, record), plain);
  const again = { ...record, ...(await sealLocal(K, '{"x":1}')) };
  assert.equal(await openLocal(K, again), '{"x":1}');
  const noFace = (await makeLock(plain, { passphrase: 'lock-pass-1', argon2: FAST })).record;
  assert.equal(noFace.passkey, undefined);
  await assert.rejects(openLock(noFace, { prf2 }), new RegExp(LOCK_ERROR));
});

test('app lock: the record is read only when whole', async () => {
  const { record } = await makeLock('{}', { passphrase: 'lock-pass-1', argon2: FAST });
  const read = (r) => () => r;
  assert.ok(lockRecord(read(record)));
  for (const bad of [null, { ...record, v: 2 }, { ...record, iv: 1 }, { ...record, pass: { ...record.pass, kdf: { name: 'PBKDF2' } } }, { ...record, passkey: { iv: 'a', wrapped: 'b' } }]) {
    assert.equal(lockRecord(read(bad)), null, JSON.stringify(bad)?.slice(0, 40));
  }
  assert.equal(lockRecord(), null, 'none in storage');
});

test('store: a protected key lives in memory only and its writes go to the sealer', () => {
  const writes = [];
  writeJSON('k.test', { a: 1 });
  protect('k.test', (s) => writes.push(s));
  prime('k.test', '{"a":2}');
  assert.deepEqual(readJSON('k.test'), { a: 2 });
  assert.equal(writeJSON('k.test', { a: 3 }), true);
  assert.deepEqual(writes, ['{"a":3}']);
  unprotect('k.test');
  removeKey('k.test');
  assert.equal(readJSON('k.test'), null);
  assert.equal(LOCK_KEY, 'bodice.lock.v1');
});
