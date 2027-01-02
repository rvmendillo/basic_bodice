// 1.35.0: one passkey (synced by iCloud Keychain) for several devices and for both places on one device (Safari and the
// Home Screen app): no new passkey each time, each place still bound by its own device key. Made-up vault only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceKey, useDeviceStore } from '../js/devicekey.js';
import { approveDevice, registerDevice, openRequest, approveRequest, unlockWithFaceId, notesKeyFromPrf, credOf, placeHere, REG_KEY } from '../js/faceid.js';
import { sealVault, changeVault, passkeyRecipients, vaultRecipients, bytesToB64 } from '../js/vault.js';
import { removeKey } from '../js/store.js';
import { readable } from './helpers/plain.mjs';

const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
const safari = memory(), homeScreen = memory(), ipad = memory();
const PRF = new Uint8Array(32).fill(5), PRF2 = new Uint8Array(32).fill(6), RAW = new Uint8Array([1, 2, 3, 4]);
const CRED = bytesToB64(RAW);
let creates = 0, gets = [];
const passkey = { rawId: RAW.buffer, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer, second: PRF2.buffer } } }) };
Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: {
  create: async () => { creates++; return passkey; },
  get: async ({ publicKey }) => { gets.push(publicKey.allowCredentials.length); return passkey; },
} });
const FAST = { argon2: { m: 64, t: 1, p: 1 } };
const vault = () => sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: btoa('x') }], { passphrase: 'demo-pass-1', ...FAST });

test('approving with the existing passkey: no new passkey, a discoverable sign-in, the entry bound to this device', async () => {
  removeKey(REG_KEY); useDeviceStore(safari); creates = 0; gets = [];
  const { text, key } = await vault();
  const e = await approveDevice('RV', key, { existing: true, both: true, owner: 'RV', text });
  assert.equal(creates, 0, 'no new passkey');
  assert.deepEqual(gets, [0], 'one sign-in, any passkey of this site (empty allowCredentials)');
  assert.deepEqual([e.id, e.cred, e.dev, e.place, e.lockFace.id], [CRED, undefined, (await deviceKey()).id, 'Browser', CRED]);
  const t2 = await changeVault(text, key, { addPasskey: e });
  assert.deepEqual((await unlockWithFaceId(t2)).key, key);
  assert.deepEqual((await notesKeyFromPrf(t2, CRED, PRF)).id, CRED);
  assert.equal(placeHere(), 'Browser');
});

test('the same passkey on a second place of the same device joins it as one device; each place opens only itself', async () => {
  removeKey(REG_KEY); useDeviceStore(safari);
  const { text, key } = await vault();
  const first = await approveDevice('RV', key, { existing: true, owner: 'RV', text });
  const t2 = await changeVault(text, key, { addPasskey: first });
  // The Home Screen app: its own device key; it asks to join "RV" with the existing passkey.
  useDeviceStore(homeScreen); creates = 0;
  const code = await registerDevice('RV', 'RV', t2, { existing: true, group: first.id });
  assert.equal(creates, 0);
  const req = await openRequest(code);
  assert.deepEqual([req.id, req.group, req.place], [CRED, first.id, 'Browser']);
  const second = await approveRequest(code, key, t2);
  assert.equal(second.cred, CRED, 'the shared passkey is kept apart from the entry id');
  assert.notEqual(second.id, first.id);
  assert.equal(second.group, first.id, 'one device, two places');
  const t3 = await changeVault(t2, key, { addPasskey: second });
  assert.equal(passkeyRecipients(t3).length, 2, 'adding the second place keeps the first');
  assert.deepEqual(vaultRecipients(t3).filter((r) => r.type === 'passkey').map((r) => [r.group ?? r.id, credOf(r)]), [[first.id, CRED], [first.id, CRED]]);
  const opened = await unlockWithFaceId(t3); // the Home Screen app: its own entry
  assert.deepEqual([opened.key, opened.id, opened.cred], [key, second.id, CRED]);
  useDeviceStore(safari);
  assert.equal((await unlockWithFaceId(t3)).id, first.id, 'Safari: its own entry');
  useDeviceStore(ipad); // another device with the same synced passkey: none of these is its own
  await assert.rejects(unlockWithFaceId(t3), /not approved yet/);
  // A request naming a device that is not in the file joins nothing.
  useDeviceStore(homeScreen); removeKey(REG_KEY);
  const lone = await approveRequest(await registerDevice('X', '', '', { group: 'nobody' }), key, text);
  assert.equal(lone.group, undefined);
  // v2 (1.46.0): any changed field breaks the request's signature
  await assert.rejects(openRequest(code.slice(0, 7) + Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(code.slice(7), 'base64url').toString()), ts: 1 })).toString('base64url')), /signature does not match/);
});

test('request v2 (1.46.0): sealed to the approvers, signed, renewed with the same key, refused once expired', async () => {
  const { withApprovers, openApprovers } = await import('../js/vault.js');
  const { renewRequest, pendingRequests } = await import('../js/faceid.js');
  removeKey(REG_KEY); useDeviceStore(homeScreen);
  const { text, key } = await vault();
  const users = await withApprovers(text, key);
  const code = await registerDevice('Bea phone', 'Bea', users, { existing: true });
  const body = JSON.parse(Buffer.from(code.slice(7), 'base64url').toString());
  assert.equal(body.v, 2);
  assert.deepEqual(readable(JSON.stringify(body), 'Bea', 'Bea phone'), [], 'no name, owner or place in plain text');
  assert.ok([body.id, body.dev, body.x, body.iv, body.box, body.sig].every((v) => /^[A-Za-z0-9_-]+$/.test(v)), 'base64url throughout');
  assert.equal(body.exp - body.ts, 7 * 24 * 3600);
  const blind = await openRequest(code);
  assert.deepEqual([blind.sealed, blind.name], [true, 'Device'], 'without the notes, who is asking stays sealed');
  const seen = await openRequest(code, { approvers: await openApprovers(users, key) });
  assert.deepEqual([seen.name, seen.owner, seen.id, seen.dev], ['Bea phone', 'Bea', CRED, (await deviceKey()).id], 'ids back in standard Base64');
  const entry = await approveRequest(code, key, users);
  assert.equal(entry.name, 'Bea phone');
  // renewal: same key and ids, new dates and signature
  assert.deepEqual(pendingRequests(), [CRED]);
  const again = await renewRequest(CRED, users), b2 = JSON.parse(Buffer.from(again.slice(7), 'base64url').toString());
  assert.deepEqual([b2.x, b2.y, b2.id, b2.dev, b2.sk.x], [body.x, body.y, body.id, body.dev, body.sk.x]);
  assert.notEqual(b2.sig, body.sig);
  assert.equal((await openRequest(again, { approvers: await openApprovers(users, key) })).name, 'Bea phone');
  // expired
  const realNow = Date.now;
  Date.now = () => realNow() + 8 * 24 * 3600 * 1000;
  try { await assert.rejects(openRequest(code), /expired: open the app on that device/); } finally { Date.now = realNow; }
  // with no approvers' key yet: still signed and sealed in the request's own box, readable by anyone
  removeKey(REG_KEY);
  const open = await openRequest(await registerDevice('Cy', '', text, { existing: true }));
  assert.equal(open.name, 'Cy');
});
