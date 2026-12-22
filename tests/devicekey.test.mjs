// One approval per device: a passkey synced by iCloud Keychain is the same on every device of an Apple ID, so each
// approval is bound to the device's own non-extractable key. Two "devices" here: two key stores, one passkey.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceKey, deviceSecret, useDeviceStore } from '../js/devicekey.js';
import { approveDevice, unlockWithFaceId, approvedHere, notesKeyFromPrf, rewrapEntry, altFor, approveRequest, readRequest, unwrapKey, ELSEWHERE, REQUEST_PREFIX } from '../js/faceid.js';
import { sealVault, changeVault, openVault } from '../js/vault.js';

const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
const phone = memory(), ipad = memory();
const PRF = new Uint8Array(32).fill(7), RAW = new Uint8Array([1, 2, 3, 4]);
const passkey = { rawId: RAW.buffer, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer } } }) };
Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: { create: async () => passkey, get: async () => passkey } });
const FAST = { argon2: { m: 64, t: 1, p: 1 } };

test('the device key: made once, kept, never readable; another device has another', async () => {
  useDeviceStore(phone);
  const a = await deviceKey(), again = await deviceKey();
  assert.equal(a, again);
  assert.equal(a.key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('raw', a.key));
  useDeviceStore(phone); // read back from the store, as after a restart
  assert.equal((await deviceKey()).id, a.id);
  useDeviceStore(ipad);
  const b = await deviceKey();
  assert.notEqual(b.id, a.id);
  assert.notDeepEqual(await deviceSecret(a.key), await deviceSecret(b.key));
  assert.equal((await deviceSecret(a.key)).length, 32);
  useDeviceStore(null);
  const idb = globalThis.indexedDB;
  delete globalThis.indexedDB;
  await assert.rejects(deviceKey(), /cannot keep a key for this device/);
  if (idb) globalThis.indexedDB = idb;
});

test('a passkey approved on one device opens the notes there only; approving the same device again updates its entry', async () => {
  useDeviceStore(phone);
  const { text, key } = await sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: btoa('x') }], { passphrase: 'demo-pass-1', ...FAST });
  const entry = await approveDevice('Phone', key, { text });
  assert.equal(entry.dev, (await deviceKey()).id);
  const file = await changeVault(text, key, { addPasskey: entry });
  assert.equal((await approvedHere(file)).name, 'Phone');
  assert.deepEqual([...(await unlockWithFaceId(file)).key], [...key]);
  assert.deepEqual([...(await notesKeyFromPrf(file, entry.id, PRF)).key], [...key]);
  await assert.rejects(unwrapKey(PRF, entry), 'the synced passkey alone does not open it');
  const again = await approveDevice('Phone', key, { text: file });
  assert.equal(again.replaces, entry.id, 'the same device: its entry is updated, not added');
  const { replaces, ...updated } = again;
  const file2 = await changeVault(file, key, { replace: { id: replaces, entry: updated } });
  assert.equal(JSON.parse(file2).recipients.filter((r) => r.type === 'passkey').length, 1);
  assert.deepEqual([...(await unlockWithFaceId(file2)).key], [...key]);

  useDeviceStore(ipad); // the iPad has the same synced passkey, not the phone's device key
  await assert.rejects(unlockWithFaceId(file), /This device is not approved yet: a passkey synced from another device/);
  await assert.rejects(rewrapEntry(entry, key, { pin: '' }), (e) => e.message === ELSEWHERE('Phone')); // an edit too
  assert.equal(await notesKeyFromPrf(file, entry.id, PRF), null);
  assert.equal(await approvedHere(file), null);
  const ipadEntry = await approveDevice('iPad', key, { text: file });
  const both = await changeVault(file, key, { addPasskey: { ...ipadEntry, id: 'aXBhZA==' } });
  assert.deepEqual([...(await openVault(both, { passphrase: 'demo-pass-1' })).key], [...key]);

  useDeviceStore(phone); // edits on the phone stay bound to the phone
  const re = await rewrapEntry(entry, key, { pin: '' });
  assert.deepEqual([...(await unwrapKey(new Uint8Array([...PRF, ...(await deviceSecret((await deviceKey()).key))]), re))], [...key]);
  const alt = await altFor(entry, key);
  assert.deepEqual([...(await unwrapKey(new Uint8Array([...PRF, ...(await deviceSecret((await deviceKey()).key))]), alt))], [...key]);
});

test('entries from before 1.24.0 (no device) still open on any device with the passkey', async () => {
  useDeviceStore(ipad);
  const { text, key } = await sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: btoa('x') }], { passphrase: 'demo-pass-1', ...FAST });
  const { dev, ...old } = await approveDevice('Old', key, { securityKey: true, text }); // a security key: never bound
  assert.equal(dev, undefined);
  const file = await changeVault(text, key, { addPasskey: old });
  assert.deepEqual([...(await unlockWithFaceId(file)).key], [...key]);
});

test('registration requests carry the device; the same device asking again updates its entry', async () => {
  useDeviceStore(phone);
  const { text, key } = await sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: btoa('x') }], { passphrase: 'demo-pass-1', ...FAST });
  const here = (await deviceKey()).id;
  const pub = (await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])).publicKey));
  const code = REQUEST_PREFIX + Buffer.from(JSON.stringify({ v: 1, id: 'cmVx', name: 'New', x: pub.x, y: pub.y, dev: here })).toString('base64url');
  assert.equal(readRequest(code).dev, here);
  const entry = await approveRequest(code, key, text);
  assert.equal(entry.dev, here);
  const file = await changeVault(text, key, { addPasskey: entry });
  const again = await approveRequest(code, key, file);
  assert.equal(again.replaces, entry.id);
  assert.equal(again.name, 'New', 'its own name is not taken by itself');
  const odd = REQUEST_PREFIX + Buffer.from(JSON.stringify({ v: 1, id: 'cmVx', name: 'New', x: pub.x, y: pub.y, dev: 'not a device id' })).toString('base64url');
  assert.equal(readRequest(odd).dev, undefined);
});
