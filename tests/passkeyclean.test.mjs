// 1.39.1: device names stay unique; a device approved again is updated in place; passkeys no longer used are retired,
// and each device asks its passkey manager (the WebAuthn Signal API) to drop them. Made-up vaults only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useDeviceStore } from '../js/devicekey.js';
import { approveRequest, uniqueEntryName, forgetPasskey, forgetRetired, canForgetPasskeys, approveDevice, REQUEST_PREFIX, REG_KEY } from '../js/faceid.js';
import { sealFiles, changeVault, retiredCreds, passkeyRecipients } from '../js/vault.js';
import { readJSON, writeJSON } from '../js/store.js';

const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
const FAST = { argon2: { m: 64, t: 1, p: 1 } };
const key = crypto.getRandomValues(new Uint8Array(32));
const users = async () => (await sealFiles({ notes: [{ name: 'a.md', caption: 'A', type: 'text/markdown', data: 'QQ==' }] }, key, { passphrase: 'made-up-pass', ...FAST })).users;
const pub = async () => crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])).publicKey);
const request = async (fields) => { const p = await pub(); return REQUEST_PREFIX + Buffer.from(JSON.stringify({ v: 1, x: p.x, y: p.y, ...fields })).toString('base64url'); };
const credOfFile = (t, name) => { const r = passkeyRecipients(t).find((x) => x.name === name); return r.cred ?? r.id; };
const DEV1 = 'AAAAAAAAAAAAAAAAAAAAAA==', DEV2 = 'BBBBBBBBBBBBBBBBBBBBBB==', DEV3 = 'CCCCCCCCCCCCCCCCCCCCCC==';

test('names: unique among devices, keys and tags (any case); another app on a device is named after it with its place', async () => {
  let file = await users();
  const a = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV1, place: 'Home Screen app' }), key, file);
  file = await changeVault(file, key, { addPasskey: a });
  await assert.rejects(approveRequest(await request({ id: 'cGsy', name: 'rv', dev: DEV2 }), key, file), /A device called “rv” is already approved: give this one another name/);
  const safari = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV2, place: 'Browser', group: a.id }), key, file);
  assert.equal(safari.name, 'RV (Browser)'); assert.equal(safari.group, a.id); assert.equal(safari.cred, 'cGsx', 'the same passkey, its own entry');
  file = await changeVault(file, key, { addPasskey: safari });
  assert.equal((await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV3, place: 'Browser', group: a.id }), key, file)).replaces, safari.id, 'the same browser again (its data cleared): replaced');
  await assert.rejects(approveRequest(await request({ id: 'b3RoZXI=', name: 'RV (Browser)', dev: DEV3 }), key, file), /“RV \(Browser\)” is already approved/);
  assert.equal(uniqueEntryName('  Bea   iPad ', file), 'Bea iPad');
  assert.equal(uniqueEntryName('', file), 'Device');
  // the vault itself refuses a name already taken (any case), but lets a rename fix an older duplicate
  await assert.rejects(changeVault(file, key, { edit: { id: safari.id, name: 'rv' } }), /“rv” is already the name of another device/);
  const renamed = await changeVault(file, key, { edit: { id: safari.id, name: 'RV Safari' } });
  assert.equal(passkeyRecipients(renamed).find((r) => r.id === safari.id).name, 'RV Safari');
  const legacy = JSON.stringify({ ...JSON.parse(file), recipients: JSON.parse(file).recipients.map((r) => (r.id === safari.id ? { ...r, name: 'RV' } : r)) });
  await changeVault(legacy, key, { setCode: { ref: 'passphrase', on: true } }); // an older file with two "RV": other changes still work
  assert.equal(passkeyRecipients(await changeVault(legacy, key, { edit: { id: safari.id, name: 'RV (Browser)' } })).filter((r) => r.name === 'RV').length, 1);
});

test('updated in place: an older entry of the same passkey with no device is bound by its new request, not added again', async () => {
  let file = await users();
  const { dev, ...old } = await approveRequest(await request({ id: 'dGlu', name: 'Tintin', dev: DEV3 }), key, file); // eslint-disable-line no-unused-vars
  file = await changeVault(file, key, { addPasskey: old }); // as before 1.24.0: no device ID
  const again = await approveRequest(await request({ id: 'dGlu', name: 'Tintin', dev: DEV3 }), key, file);
  assert.equal(again.replaces, old.id); assert.equal(again.dev, DEV3);
  const { replaces, ...entry } = again;
  file = await changeVault(file, key, { replace: { id: replaces, entry } });
  assert.deepEqual(passkeyRecipients(file).map((r) => [r.name, r.dev]), [['Tintin', DEV3]]);
  await assert.rejects(changeVault(file, key, { replace: { id: 'nope', entry } }), /no such device to update/);
  await assert.rejects(changeVault(file, key, { replace: { id: entry.id, entry: { id: 'x' } } }), /no such device to update/);
});

test('retired: a passkey no entry uses any more is listed; one still used by another entry is not; refused when chosen again', async () => {
  let file = await users();
  const a = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV1 }), key, file);
  file = await changeVault(file, key, { addPasskey: a });
  const b = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV2, place: 'Browser', group: a.id }), key, file);
  file = await changeVault(file, key, { addPasskey: b });
  file = await changeVault(file, key, { remove: a.id });
  assert.deepEqual(retiredCreds(file), [], 'the passkey is still used by the browser entry');
  file = await changeVault(file, key, { remove: b.id });
  assert.deepEqual(retiredCreds(file), ['cGsx']);
  file = await changeVault(file, key, { retire: ['b2xk', 'cGsx'] });
  assert.deepEqual(retiredCreds(file), ['cGsx', 'b2xk'], 'each once');
  await assert.rejects(changeVault(file, key, { retire: ['bad id!'] }), /give passkey ids to retire/);
  await assert.rejects(approveRequest(await request({ id: 'cGsx', name: 'Back', dev: DEV1 }), key, file), /That passkey is no longer used/);
  const c = await approveRequest(await request({ id: 'b2xk', name: 'Again', dev: DEV3 }), key, await changeVault(file, key, { setCode: { ref: 'passphrase', on: false } }).then((f) => JSON.stringify({ ...JSON.parse(f), retired: [] })));
  file = await changeVault(file, key, { addPasskey: { ...c, id: 'b2xk' } });
  assert.deepEqual(retiredCreds(file), ['cGsx'], 'approved again: no longer retired');
  assert.deepEqual(retiredCreds('not json'), []);
});

test('older passkeys: removed only when asked, never one an app lock here uses; this device\'s records of them go', async () => {
  const calls = [];
  const P = globalThis.PublicKeyCredential;
  globalThis.PublicKeyCredential = { signalUnknownCredential: async (o) => { calls.push(o); } };
  globalThis.location ??= { hostname: 'rvmendillo.github.io' };
  let file = await users();
  file = await changeVault(file, key, { retire: ['ab+c/def12345678901==', 'cGsx', 'a2VlcA=='] });
  writeJSON(REG_KEY, { cGsx: { iv: 'x', sealed: 'y' }, keep: { iv: 'x', sealed: 'y' } });
  assert.equal(canForgetPasskeys(), true);
  assert.deepEqual(await forgetRetired(file, ['a2VlcA==']), { asked: 2, kept: 1 });
  assert.deepEqual(calls.map((o) => [o.rpId, o.credentialId]), [[location.hostname, 'ab-c_def12345678901'], [location.hostname, 'cGsx']], 'base64url ids; the kept one never');
  assert.deepEqual(Object.keys(readJSON(REG_KEY)), ['keep']);
  assert.deepEqual(await forgetRetired(file), { asked: 3, kept: 0 }, 'asked again when asked again (nothing kept this time)');
  globalThis.PublicKeyCredential = { signalUnknownCredential: async () => { throw new Error('not allowed'); } };
  assert.equal(await forgetPasskey('cGsx'), false);
  assert.deepEqual(await forgetRetired(file), { asked: 0, kept: 0 });
  globalThis.PublicKeyCredential = {}; // no Signal API (older Safari)
  assert.equal(canForgetPasskeys(), false); assert.equal(await forgetPasskey('cGsx'), false);
  globalThis.PublicKeyCredential = P;
});

test('approving this device with a retired passkey chosen is refused (it is not deleted: an app lock may use it)', async () => {
  useDeviceStore(memory());
  const RAW = new Uint8Array([9, 9, 9, 9]), PRF = new Uint8Array(32).fill(3);
  const passkey = { rawId: RAW.buffer, response: { userHandle: new Uint8Array([5]).buffer }, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer } } }) };
  Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: { create: async () => passkey, get: async () => passkey } });
  const dropped = [];
  globalThis.PublicKeyCredential = { signalUnknownCredential: async (o) => { dropped.push(o.credentialId); } };
  const file = await changeVault(await users(), key, { retire: ['CQkJCQ=='] });
  await assert.rejects(approveDevice('Phone', key, { text: file, existing: true }), /That passkey is no longer used/);
  assert.deepEqual(dropped, [], 'refused, not deleted');
  const ok = await approveDevice('Phone', key, { text: await users(), existing: true });
  assert.equal(ok.id, 'CQkJCQ=='); assert.equal(ok.replaces, undefined);
  delete globalThis.PublicKeyCredential;
});

test('website data cleared: the same app registering again (a new device key) replaces its own entry; the device it joins is kept', async () => {
  let file = await users();
  const home = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV1, place: 'Home Screen app' }), key, file);
  file = await changeVault(file, key, { addPasskey: home });
  const safari = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV2, place: 'Browser', group: home.id }), key, file);
  assert.equal(safari.replaces, undefined, 'Safari joins RV: the Home Screen app\'s entry stays');
  file = await changeVault(file, key, { addPasskey: safari });
  // Safari's website data cleared: a new device key; it asks again as another app on RV
  const again = await approveRequest(await request({ id: 'cGsx', name: 'RV', dev: DEV3, place: 'Browser', group: home.id }), key, file);
  assert.equal(again.replaces, safari.id); assert.equal(again.name, 'RV (Browser)'); assert.equal(again.dev, DEV3);
  const { replaces, ...entry } = again;
  file = await changeVault(file, key, { replace: { id: replaces, entry } });
  assert.deepEqual(passkeyRecipients(file).map((r) => [r.name, r.dev]), [['RV', DEV1], ['RV (Browser)', DEV3]]);
  // the Home Screen app's data cleared: a device of its own, the same name and passkey
  const home2 = await approveRequest(await request({ id: 'cGsx', name: 'rv', dev: 'DDDDDDDDDDDDDDDDDDDDDD==', place: 'Home Screen app' }), key, file);
  assert.equal(home2.replaces, home.id);
  // another device with the same passkey and another name is a device of its own
  const ipad = await approveRequest(await request({ id: 'cGsx', name: 'RV iPad', dev: 'EEEEEEEEEEEEEEEEEEEEEE==', place: 'Browser' }), key, file);
  assert.equal(ipad.replaces, undefined);
});

test('restore after a data clear: a PIN brings a restore copy; Face ID + the PIN open it on the new device key and bind it there', async () => {
  const { restoreHere, restorable, rewrapEntry, unlockWithFaceId, PIN_ERROR } = await import('../js/faceid.js');
  const RAW = new Uint8Array([4, 4, 4, 4]), PRF = new Uint8Array(32).fill(6), PRF2 = new Uint8Array(32).fill(8);
  const passkey = { rawId: RAW.buffer, response: {}, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer, second: PRF2.buffer } } }) };
  Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: { create: async () => passkey, get: async () => passkey } });
  const phone = memory(), cleared = memory();
  useDeviceStore(phone);
  let file = await users();
  const entry = await approveDevice('Phone', key, { text: file, pin: '246810', pinOptional: true });
  assert.ok(entry.rescue?.pin?.salt && entry.rescue.wrapped, 'a PIN: a restore copy');
  file = await changeVault(file, key, { addPasskey: entry });
  assert.deepEqual([...(await unlockWithFaceId(file)).key], [...key], 'Face ID alone on this device (the PIN is optional)');
  useDeviceStore(cleared); // the website data cleared: a new device key
  await assert.rejects(unlockWithFaceId(file), /not approved yet/);
  assert.deepEqual(restorable(file).map((r) => r.name), ['Phone']);
  await assert.rejects(restoreHere(file, ''), /Type the PIN/);
  await assert.rejects(restoreHere(file, '111111'), (e) => e.message === PIN_ERROR);
  const back = await restoreHere(file, '246810');
  assert.deepEqual([...back.key], [...key]); assert.equal(back.replaces, entry.id); assert.equal(back.prf2.length, 32);
  file = await changeVault(file, key, { replace: { id: back.replaces, entry: back.entry } });
  assert.deepEqual([...(await unlockWithFaceId(file)).key], [...key], 'bound here again: Face ID alone');
  assert.ok(passkeyRecipients(file)[0].rescue, 'the restore copy stays for the next clear');
  // the PIN removed: no restore copy; set again: one
  const noPin = await rewrapEntry(passkeyRecipients(file)[0], key, { pin: '' });
  assert.equal(noPin.rescue, undefined);
  const plain = await changeVault(file, key, { rewrap: noPin });
  assert.equal(restorable(plain).length, 0);
  await assert.rejects(restoreHere(plain, '246810'), /No approved device can be restored here/);
  const withPin = await rewrapEntry(passkeyRecipients(plain)[0], key, { pin: '135790', pinOptional: true });
  assert.ok(withPin.rescue && withPin.alt);
  // a passkey without a restore copy chosen: refused
  const other = { ...passkeyRecipients(file)[0], id: 'b3RoZXI=', cred: 'b3RoZXI=', name: 'Other' };
  await assert.rejects(restoreHere(JSON.stringify({ ...JSON.parse(file), recipients: [...JSON.parse(file).recipients.filter((r) => r.type !== 'passkey'), other] }), '246810', ['b3RoZXI=']), /That passkey has no restore copy/);
  useDeviceStore(null);
});

test('1.43.0: a restore copy without a PIN (Face ID alone) moves this app\'s approval to its new device ID after a data clear', async () => {
  const { restoreHere, restorable, wantsRestore, wrapKey, unlockWithFaceId, rewrapEntry } = await import('../js/faceid.js');
  const RAW = new Uint8Array([5, 5, 5, 5]), PRF = new Uint8Array(32).fill(3), PRF2 = new Uint8Array(32).fill(4);
  const passkey = { rawId: RAW.buffer, response: {}, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer, second: PRF2.buffer } } }) };
  Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: { create: async () => passkey, get: async () => passkey } });
  useDeviceStore(memory());
  let file = await users();
  const safari = await approveDevice('RV (Browser)', key, { text: file }); // Face ID alone: no PIN, so no restore copy yet
  assert.equal(safari.rescue, undefined);
  file = await changeVault(file, key, { addPasskey: safari });
  const added = passkeyRecipients(file).find((r) => r.id === safari.id);
  assert.ok(wantsRestore(added), 'Face ID alone: it wants a restore copy');
  const cred = credOfFile(file, 'RV (Browser)');
  const home = { ...passkeyRecipients(file)[0], id: 'aG9tZQ==', name: 'RV', place: 'Home Screen app', dev: DEV1 }; // the Home Screen app: the same passkey, its own entry
  file = JSON.stringify({ ...JSON.parse(file), recipients: [...JSON.parse(file).recipients, { ...home, cred }] });
  assert.equal(restorable(file).length, 0, 'none yet: a clear now could not be restored');
  // the next Face ID unlock adds the copy (js/app.js), with the place of the app it is on
  const copy = await wrapKey(PRF, key);
  await assert.rejects(changeVault(file, key, { restore: { id: 'bm9uZQ==', ...copy } }), /no such device/);
  await assert.rejects(changeVault(file, key, { restore: { id: safari.id, iv: 1, wrapped: 'x' } }), /no such device/);
  await assert.rejects(changeVault(file, key, { restore: { id: safari.id, ...copy, place: 7 } }), /no such device/);
  file = await changeVault(file, key, { restore: { id: safari.id, ...copy, place: 'Somewhere' } });
  const withCopy = passkeyRecipients(file).find((r) => r.id === safari.id);
  assert.deepEqual(withCopy.restore, copy); assert.equal(withCopy.place, 'Browser', 'a place already set is kept');
  assert.equal(wantsRestore(withCopy), false); assert.equal(wantsRestore({ ...added, pin: {} }), false); assert.equal(wantsRestore({ ...added, server: {} }), false);
  assert.equal(wantsRestore({ ...added, kind: 'key' }), false); assert.equal(wantsRestore(null), false);
  assert.deepEqual(restorable(file).map((r) => r.name), ['RV (Browser)']);
  // Safari clears the site's data (7 days without a visit): a new device key, the same synced passkey
  useDeviceStore(memory());
  await assert.rejects(unlockWithFaceId(file), /not approved yet/);
  const back = await restoreHere(file, '');
  assert.deepEqual([...back.key], [...key], 'Face ID alone: no PIN');
  assert.equal(back.replaces, safari.id, 'this app\'s entry (Browser), not the Home Screen app\'s');
  assert.equal(back.entry.place, 'Browser'); assert.ok(back.entry.dev && back.entry.dev !== safari.dev); assert.deepEqual(back.entry.restore, copy, 'its copy stays for the next clear');
  file = await changeVault(file, key, { replace: { id: back.replaces, entry: back.entry } });
  assert.deepEqual([...(await unlockWithFaceId(file)).key], [...key], 'bound here again: Face ID alone opens it');
  assert.equal(passkeyRecipients(file).find((r) => r.id === home.id).dev, DEV1, 'the Home Screen app\'s entry untouched');
  // only the other app's entry for this passkey: refused, it is not taken from it
  const onlyHome = JSON.stringify({ ...JSON.parse(file), recipients: JSON.parse(file).recipients.filter((r) => r.id !== safari.id).map((r) => (r.id === home.id ? { ...r, restore: copy } : r)) });
  await assert.rejects(restoreHere(onlyHome, ''), /approved for the other app on that device/);
  // an older entry with no place, the only one of its passkey: it is this app's
  const older = JSON.stringify({ ...JSON.parse(onlyHome), recipients: JSON.parse(onlyHome).recipients.map((r) => (r.id === home.id ? { ...r, place: undefined } : r)) });
  assert.equal((await restoreHere(older, '')).replaces, home.id);
  // a copy that does not open (another passkey's secret), and no PIN copy to fall back on: refused
  const wrong = JSON.stringify({ ...JSON.parse(file), recipients: JSON.parse(file).recipients.map((r) => (r.id === safari.id ? { ...r, restore: { ...copy, wrapped: JSON.parse(onlyHome).check.data } } : r)) });
  await assert.rejects(restoreHere(wrong, ''), /That restore copy did not open/);
  // a PIN set later: the copy without it goes (the PIN copy replaces it); the PIN removed again: no copy until the next unlock
  const pinned = await rewrapEntry(passkeyRecipients(file).find((r) => r.id === safari.id), key, { pin: '864200' });
  const withPin = passkeyRecipients(await changeVault(file, key, { rewrap: pinned })).find((r) => r.id === safari.id);
  assert.ok(withPin.rescue && !withPin.restore && withPin.pin);
  const noPin = passkeyRecipients(await changeVault(file, key, { rewrap: { id: safari.id, iv: pinned.iv, wrapped: pinned.wrapped } })).find((r) => r.id === safari.id);
  assert.deepEqual(noPin.restore, copy, 'a rewrap without a PIN keeps the copy');
  await assert.rejects(changeVault(await changeVault(file, key, { rewrap: pinned }), key, { restore: { id: safari.id, ...copy } }), /no such device/, 'never for an entry with a PIN');
  useDeviceStore(null);
});

test('1.43.0: the users file refuses a damaged restore copy or shared token; older apps ignore both', async () => {
  const { vaultRecipients: parseVault } = await import('../js/vault.js'); // a damaged file: no ways in at all
  const file = JSON.parse(await users());
  const pass = file.recipients[0];
  const one = (extra) => JSON.stringify({ ...file, ...extra });
  assert.equal(parseVault(one({ publish: { v: 1, iv: 'a', data: 'b' } })).length, 1);
  assert.equal(parseVault(one({ publish: { iv: 1 } })).length, 0);
  assert.equal(parseVault(one({ publish: null })).length, 0);
  const pk = { type: 'passkey', id: 'cGs=', name: 'P', iv: 'a', wrapped: 'b' };
  assert.equal(parseVault(one({ recipients: [pass, { ...pk, restore: { iv: 'c', wrapped: 'd' } }] })).length, 2);
  assert.equal(parseVault(one({ recipients: [pass, { ...pk, restore: { iv: 'c' } }] })).length, 0);
});
