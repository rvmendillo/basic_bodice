import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCK_KEY, LOCK_ERROR, lockRecord, makeLock, openLock, openLocal, sealLocal } from '../js/applock.js';
import { readJSON, writeJSON, protect, unprotect, prime, removeKey } from '../js/store.js';
import { readable } from './helpers/plain.mjs';

const FAST = { m: 64, t: 1, p: 1 };

test('app lock: the saved data sealed under K; K opens with the passphrase or the Face ID secret, nothing else', async () => {
  const plain = JSON.stringify({ v: 2, profiles: [{ name: 'Ana' }] });
  await assert.rejects(makeLock(plain, { passphrase: 'short', argon2: FAST }), /at least 8 characters/);
  const prf2 = crypto.getRandomValues(new Uint8Array(32));
  const { record, K } = await makeLock(plain, { passphrase: 'lock-pass-1', face: { id: 'aWQx', prf2 }, argon2: FAST });
  assert.deepEqual(readable(plain, 'Ana'), ['Ana']); assert.deepEqual(readable(JSON.stringify(record), 'Ana'), [], 'no plain data in the record');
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

test('users: a 1.17.0 lock becomes the first user; damaged users are skipped; names are cleaned', async () => {
  const { loadUsers, USERS_KEY, newUserId, cleanUserName } = await import('../js/applock.js');
  const { record } = await makeLock('{}', { passphrase: 'lock-pass-1', argon2: FAST });
  const store = { [LOCK_KEY]: record };
  const read = (k) => store[k] ?? null;
  let moved = null;
  const users = loadUsers(read, (u) => { moved = u; });
  assert.equal(users.length, 1); assert.equal(users[0].name, 'Owner'); assert.equal(moved, users);
  assert.deepEqual(loadUsers(read), users, 'no move callback: still read');
  store[USERS_KEY] = { v: 1, users: [{ id: 'a', name: 'Ana', ...record }, { id: 'b', name: 'Bad' }, null] };
  assert.deepEqual(loadUsers(read).map((u) => u.name), ['Ana']);
  assert.deepEqual(loadUsers(() => null), []);
  assert.match(newUserId(), /^u[A-Za-z0-9]{6,8}$/);
  assert.equal(cleanUserName('  Ana   Cruz  '), 'Ana Cruz');
  assert.equal(cleanUserName('   '), 'User');
  assert.equal(cleanUserName('x'.repeat(40)).length, 30);
});

test('rewrapPass: the new passphrase opens the lock, the old one does not; short ones refused', async () => {
  const { rewrapPass } = await import('../js/applock.js');
  const { record, K } = await makeLock('{}', { passphrase: 'old-pass-123', argon2: FAST });
  const next = { ...record, ...(await rewrapPass(K, 'new-pass-456', FAST)) };
  assert.deepEqual(await openLock(next, { passphrase: 'new-pass-456' }), K);
  await assert.rejects(openLock(next, { passphrase: 'old-pass-123' }), new RegExp(LOCK_ERROR));
  await assert.rejects(rewrapPass(K, 'short', FAST), /at least 8 characters/);
});

test('lock with Face ID only, or Face ID + PIN, no passphrase; at least one way in', async () => {
  const { PIN_NEEDED, LOCK_PIN_ERROR } = await import('../js/applock.js');
  const prf2 = crypto.getRandomValues(new Uint8Array(32));
  await assert.rejects(makeLock('{}', { argon2: FAST }), /at least 8 characters/, 'no way in');
  await assert.rejects(makeLock('{}', { passphrase: 'short', face: { id: 'a', prf2 }, argon2: FAST }), /at least 8 characters/, 'a short passphrase is still refused');
  const solo = await makeLock('{"x":1}', { face: { id: 'aWQx', prf2 }, argon2: FAST });
  assert.equal(solo.record.pass, undefined); assert.ok(lockRecord(() => solo.record), 'a Face ID-only record is valid');
  assert.deepEqual(await openLock(solo.record, { prf2 }), solo.K);
  await assert.rejects(openLock(solo.record, { passphrase: 'anything-1' }), new RegExp(LOCK_ERROR));
  const withPin = await makeLock('{}', { face: { id: 'aWQx', prf2 }, pin: '246813', argon2: FAST });
  assert.equal(withPin.record.passkey.pin.name, 'Argon2id');
  await assert.rejects(openLock(withPin.record, { prf2 }), new RegExp(PIN_NEEDED.slice(0, 15)));
  await assert.rejects(openLock(withPin.record, { prf2, pin: '000000' }), new RegExp(LOCK_PIN_ERROR));
  assert.deepEqual(await openLock(withPin.record, { prf2, pin: '246813' }), withPin.K);
  await assert.rejects(makeLock('{}', { face: { id: 'a', prf2 }, pin: '12', argon2: FAST }), /at least 6 characters/);
  for (const bad of [{ ...solo.record, passkey: undefined }, { ...withPin.record, passkey: { ...withPin.record.passkey, pin: { name: 'PBKDF2' } } }]) assert.equal(lockRecord(() => bad), null);
});
