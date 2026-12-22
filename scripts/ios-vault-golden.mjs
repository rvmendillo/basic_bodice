// Test vectors for the native app's class notes (story 9.2): a made-up vault (vault v4: the users file and the notes
// part) with an entry approved for a native app's request, the app's made-up key, and what the notes hold. Both the web
// code (tests/nativenotes.test.mjs) and the Swift code (NotesKitTests) open these same files, so their formats agree.
// Made-up notes and a made-up key only. Run: node scripts/ios-vault-golden.mjs [dir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, webcrypto } from 'node:crypto';
import { sealFiles, changeVault } from '../js/vault.js';
import { approveRequest, REQUEST_PREFIX, NATIVE_PLACE } from '../js/faceid.js';

const out = process.argv[2] ?? new URL('../ios/BodiceKit/Tests/NotesKitTests/Vault/', import.meta.url).pathname;
const subtle = webcrypto.subtle;
const b64 = (bytes) => Buffer.from(bytes).toString('base64');

const NOTE = '# Made-up note\n\nThis is not from the class notes: it only tests that the iOS app reads what the web app seals.\n\n- Bust 34 4/8\n- Waist 28\n';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; // 1x1 pixel
const items = [
  { name: 'made-up.md', caption: 'A made-up note', type: 'text/markdown', data: Buffer.from(NOTE).toString('base64') },
  { name: 'made-up.png', caption: 'A made-up photo', type: 'image/png', data: PNG },
];

const key = webcrypto.getRandomValues(new Uint8Array(32));
const { users, files } = await sealFiles({ notes: items }, key, { passphrase: 'made-up-pass', argon2: { m: 64, t: 1, p: 1 } });

// The native app's request: its own P-256 key (in the Secure Enclave on an iPhone; a software key here).
const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const jwk = await subtle.exportKey('jwk', pair.privateKey);
const id = b64(Buffer.from('made-up-app-id-1')), dev = b64(Buffer.from('made-up-device-1'));
const request = REQUEST_PREFIX + Buffer.from(JSON.stringify({ v: 1, id, name: 'Made-up iPhone app', owner: 'Tester', x: jwk.x, y: jwk.y, at: '2026-12-22', dev, place: NATIVE_PLACE })).toString('base64url');
const { replaces: _r, ...entry } = await approveRequest(request, key, users); // eslint-disable-line no-unused-vars
const approved = await changeVault(users, key, { addPasskey: entry });

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'users.enc.json'), approved);
writeFileSync(join(out, 'notes.enc.json'), files['notes.enc.json']);
writeFileSync(join(out, 'request.txt'), `${request}\n`);
writeFileSync(join(out, 'app-key.json'), `${JSON.stringify({ d: jwk.d, x: jwk.x, y: jwk.y, id, dev }, null, 2)}\n`);
writeFileSync(join(out, 'expected.json'), `${JSON.stringify({ items: items.map(({ name, caption, type, data }) => ({ name, caption, type, sha256: createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex') })) }, null, 2)}\n`);
console.log(`Vault vectors written to ${out}`);
