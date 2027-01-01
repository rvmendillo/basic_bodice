// The native iOS app's class notes (1.42.0, story 9.2): it joins with its own Face ID key (a request in the web app's
// format, place "iOS app"), is approved like any device, and opens the notes with that key. These tests open the
// committed test vectors (scripts/ios-vault-golden.mjs) with the web code; NotesKitTests opens the same files in Swift.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { useDeviceStore } from '../js/devicekey.js';
import { readRequest, approveRequest, usableHere, NATIVE_PLACE } from '../js/faceid.js';
import { openVault, openPart, passkeyRecipients } from '../js/vault.js';

const dir = new URL('../ios/BodiceKit/Tests/NotesKitTests/Vault/', import.meta.url);
const file = (n) => readFileSync(new URL(n, dir), 'utf8');
const users = file('users.enc.json'), notes = file('notes.enc.json'), app = JSON.parse(file('app-key.json'));
const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };

/** What NotesKit does: ECDH with the approval's key, HKDF (as js/faceid.js wrapping), AES-GCM: the master key. */
async function openAsTheApp(entry, jwk = app) {
  const P256 = { name: 'ECDH', namedCurve: 'P-256' };
  const priv = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y, ext: true }, P256, false, ['deriveBits']);
  const pub = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: entry.epk.x, y: entry.epk.y, ext: true }, P256, true, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('Basic Bodice Block class notes v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(entry.iv, 'base64') }, k, Buffer.from(entry.wrapped, 'base64')));
}
const appEntry = () => passkeyRecipients(users).find((r) => (r.cred ?? r.id) === app.id && r.dev === app.dev);

test('the iOS app\'s request: the web app reads it, with its place', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T12:00:00Z') }); // the day it was made: a request can be approved for 7 days
  const r = readRequest(file('request.txt'));
  assert.equal(NATIVE_PLACE, 'iOS app');
  assert.deepEqual([r.id, r.dev, r.place, r.name, r.owner], [app.id, app.dev, 'iOS app', 'Made-up iPhone app', 'Tester']);
});

test('the vectors: the app\'s entry opens with its own key; the check passes; the notes part opens to what was sealed', async () => {
  const entry = appEntry();
  assert.ok(entry?.epk && entry.place === 'iOS app');
  const master = await openAsTheApp(entry);
  assert.equal(master.length, 32);
  const opened = await openVault(users, { key: master });
  assert.ok(opened.parts?.notes, 'the users file names its notes part');
  const items = await openPart(notes, master, 'notes'), want = JSON.parse(file('expected.json')).items;
  assert.deepEqual(items.map(({ name, caption, type, data }) => ({ name, caption, type, sha256: createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex') })), want);
});

test('another key opens nothing; a tampered part is refused', async () => {
  const other = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])).privateKey);
  await assert.rejects(openAsTheApp(appEntry(), other));
  const master = await openAsTheApp(appEntry()), o = JSON.parse(notes);
  const flipped = Buffer.from(o.data, 'base64'); flipped[0] ^= 1;
  await assert.rejects(openPart(JSON.stringify({ ...o, data: flipped.toString('base64') }), master, 'notes'), /Wrong passphrase or damaged file/);
  await assert.rejects(openPart(JSON.stringify({ ...o, part: 'voice' }), master, 'voice'), /Wrong passphrase or damaged file/, 'a part cannot pass for another');
});

test('approved again (a new key on the same iPhone), its entry is updated in place; the web never uses it for Face ID', async () => {
  useDeviceStore(memory());
  const pair = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])).publicKey);
  const again = `BBREQ1.${Buffer.from(JSON.stringify({ v: 1, id: app.id, name: 'Made-up iPhone app', owner: 'Tester', x: pair.x, y: pair.y, at: new Date().toISOString().slice(0, 10), dev: app.dev, place: 'iOS app' })).toString('base64url')}`;
  const master = await openAsTheApp(appEntry());
  const entry = await approveRequest(again, master, users);
  assert.equal(entry.replaces, appEntry().id, 'the same app (its device id): updated, not added');
  assert.equal(entry.place, 'iOS app');
  assert.deepEqual((await usableHere(users)).map((r) => r.name), [], 'on a web device the app\'s entry is not offered for Face ID');
  useDeviceStore(null);
});

test('safety code: the web app and the native app work out the same code (ios VaultTests.webSafety)', async () => {
  const { requestSafetyCode } = await import('../js/faceid.js');
  assert.equal(await requestSafetyCode('BBREQ1.made-up'), '132 200');
});
