// Story 9.4: a device approved by request (or an older entry with no device ID) is bound to its own device's ID.
// Two "devices": two key stores, one synced passkey. The vault is made up; no real notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceKey, useDeviceStore } from '../js/devicekey.js';
import { registerDevice, approveRequest, unlockWithFaceId, convertRequestEntry, canBindHere, bindable, wrapKey, wrapFields, ELSEWHERE, markQueued, REG_KEY } from '../js/faceid.js';
import { sealVault, changeVault, openVault, passkeyRecipients, bytesToB64 } from '../js/vault.js';
import { readJSON, removeKey } from '../js/store.js';

const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
const phone = memory(), ipad = memory();
const PRF = new Uint8Array(32).fill(9), RAW = new Uint8Array([9, 8, 7, 6]);
const passkey = { rawId: RAW.buffer, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer } } }) };
Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: { create: async () => passkey, get: async () => passkey } });
const FAST = { argon2: { m: 64, t: 1, p: 1 } };
const vault = () => sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: btoa('x') }], { passphrase: 'demo-pass-1', ...FAST });
const entryOf = (text) => passkeyRecipients(text)[0];

test('registration options: kept sealed on the device, applied on the first Face ID unlock as a bound entry', async () => {
  removeKey(REG_KEY); useDeviceStore(phone);
  const { text, key } = await vault();
  await assert.rejects(registerDevice('Tintin', 'Tintin', '', { pin: '12' }), /at least 6 characters/);
  const code = await registerDevice('Tintin', 'Tintin', '', { pin: '246813', pinOptional: true, scope: 'app' });
  const rec = readJSON(REG_KEY)[bytesToB64(RAW)];
  assert.ok(rec.pend?.sealed && !JSON.stringify(rec).includes('246813'), 'the PIN is never kept in the clear');
  const t2 = await changeVault(text, key, { addPasskey: await approveRequest(code, key) });
  const got = await unlockWithFaceId(t2);
  assert.deepEqual(got.key, key); assert.equal(got.scope, 'app');
  const t3 = await changeVault(t2, key, { convert: got.convert });
  markQueued(bytesToB64(RAW)); markQueued('none');
  const again = await unlockWithFaceId(t2); // still unpublished: opens, but the options are not queued twice
  assert.deepEqual(again.key, key); assert.equal(again.convert, undefined);
  const e = entryOf(t3);
  assert.equal(e.epk, undefined); assert.equal(e.dev, (await deviceKey()).id); assert.ok(e.pin && e.alt);
  assert.deepEqual((await unlockWithFaceId(t3, '246813')).key, key);
  assert.deepEqual((await openVault(t3, await unlockWithFaceId(t3))).key, key, 'PIN optional: opens without it');
  await assert.rejects(unlockWithFaceId(t3, '000000'), /Wrong PIN/);
  assert.equal(bindable(e), false, 'bound now: nothing to update');
  // Another device on the same Apple ID: cannot open, cannot convert, cannot bind.
  useDeviceStore(ipad);
  await assert.rejects(unlockWithFaceId(t3), /not approved yet/);
  assert.equal(await canBindHere(entryOf(t2)), false);
  await assert.rejects(convertRequestEntry(entryOf(t2), key), { message: ELSEWHERE('Tintin') });
});

test('an old request entry with no device ID (Tintin): updated on its own device only; without options, none applied', async () => {
  removeKey(REG_KEY); useDeviceStore(phone);
  const { text, key } = await vault();
  const code = await registerDevice('Tintin', '', '');
  assert.equal(readJSON(REG_KEY)[bytesToB64(RAW)].pend, undefined);
  const { dev, ...old } = await approveRequest(code, key); // eslint-disable-line no-unused-vars
  const t2 = await changeVault(text, key, { addPasskey: old });
  assert.equal((await unlockWithFaceId(t2)).convert, undefined);
  assert.equal(bindable(entryOf(t2)), true); assert.equal(await canBindHere(entryOf(t2)), true);
  await assert.rejects(convertRequestEntry(entryOf(t2), key, { pin: '1' }), /at least 6/);
  useDeviceStore(ipad); // the iPad has its own device key; the sealed request key is only on the phone (gone here)
  const saved = readJSON(REG_KEY); removeKey(REG_KEY);
  await assert.rejects(convertRequestEntry(entryOf(t2), key), { message: ELSEWHERE('Tintin') });
  const { writeJSON } = await import('../js/store.js'); writeJSON(REG_KEY, saved);
  useDeviceStore(phone);
  const w = await convertRequestEntry(entryOf(t2), key, { pin: '135790' });
  const t3 = await changeVault(t2, key, { convert: w });
  assert.equal(entryOf(t3).dev, (await deviceKey()).id); assert.equal(entryOf(t3).epk, undefined);
  assert.deepEqual((await unlockWithFaceId(t3, '135790')).key, key);
  await assert.rejects(convertRequestEntry(entryOf(t2), new Uint8Array(32)), /did not open the notes/, 'the key must be the one the entry holds');
});

test('a direct entry from before 1.24.0 (synced, no device ID): bound to the device that updates it', async () => {
  removeKey(REG_KEY); useDeviceStore(phone);
  const { text, key } = await vault();
  const id = bytesToB64(RAW);
  const t2 = await changeVault(text, key, { addPasskey: { id, name: 'Old', ...(await wrapKey(PRF, key)) } });
  const w = await convertRequestEntry(entryOf(t2), key);
  const t3 = await changeVault(t2, key, { convert: w });
  assert.deepEqual((await unlockWithFaceId(t3)).key, key);
  useDeviceStore(ipad);
  await assert.rejects(unlockWithFaceId(t3), /not approved yet/);
  useDeviceStore(phone);
  // PIN only: cannot be checked without the PIN, so it is typed again and the new wrap uses it.
  const pinned = await changeVault(text, key, { addPasskey: { id, name: 'Pinned', ...(await wrapFields(PRF, key, { pin: '864213' })) } });
  const t4 = await changeVault(pinned, key, { convert: await convertRequestEntry(entryOf(pinned), key, { pin: '864213' }) });
  assert.deepEqual((await unlockWithFaceId(t4, '864213')).key, key);
  // Wrapped with another passkey's secret: refused.
  const other = await changeVault(text, key, { addPasskey: { id, name: 'Other', ...(await wrapKey(new Uint8Array(32).fill(1), key)) } });
  await assert.rejects(convertRequestEntry(entryOf(other), key), /did not open the notes/);
});

test('vault convert: only a known Face ID passkey, a well-formed device ID, never another device\'s', async () => {
  useDeviceStore(phone);
  const { text, key } = await vault();
  const id = bytesToB64(RAW), wrap = await wrapKey(PRF, key), dev = (await deviceKey()).id;
  const t2 = await changeVault(text, key, { addPasskey: { id, name: 'X', dev, ...wrap } });
  const bad = [{ id: 'nope', dev, ...wrap }, { id, dev: 'short', ...wrap }, { id, dev: 'A'.repeat(22) + '==', ...wrap }, { id, dev, iv: 1, wrapped: 'x' }];
  for (const c of bad) await assert.rejects(changeVault(t2, key, { convert: c }), /no such device to update/);
  const keyEntry = await changeVault(text, key, { addPasskey: { id, name: 'K', kind: 'key', ...wrap } });
  await assert.rejects(changeVault(keyEntry, key, { convert: { id, dev, ...wrap } }), /no such device/);
  assert.equal(entryOf(await changeVault(t2, key, { convert: { id, dev, ...wrap } })).dev, dev);
  assert.equal(bindable(null), false); assert.equal(await canBindHere({ type: 'tag' }), false);
  assert.equal(await canBindHere({ type: 'passkey', dev, id }), false, 'already bound here');
});
