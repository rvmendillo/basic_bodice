import test from 'node:test';
import assert from 'node:assert/strict';
import { sealVault, openVault, splitVault, sealFiles, sealPart, openPart, changeVault, vaultRecipients, passkeyRecipients, vaultHasTotp, vaultTotp,
  needsCode, partOf, USERS_FILE, PART_FILES, NOTES_ERROR } from '../js/vault.js';

const b = (s) => Buffer.from(s).toString('base64');
const ITEMS = [
  { name: 'a.md', caption: 'a', type: 'text/markdown', data: b('## 1. Made-up\n\n**1. Square** text') },
  { name: 'photos/p1.webp', caption: 'p1', type: 'image/webp', data: b('RIFF') },
  { name: 'voice/1-x.m4a', caption: 'x', type: 'audio/mp4', data: b('aud') },
  { name: 'comic/1-x.json', caption: 'c', type: 'application/json', data: b('[]') },
  { name: 'voice/comic/1-x-0.m4a', caption: 'c0', type: 'audio/mp4', data: b('cv') },
];
const OPTS = { passphrase: 'made-up pass phrase', iterations: 1000 };

test('v4: a v3 file splits into the users file and one file per part, opened by every way in', async () => {
  const { text, key } = await sealVault(ITEMS, OPTS);
  const { users, files } = await splitVault(text, key);
  assert.deepEqual(Object.keys(files), [PART_FILES.notes, PART_FILES.voice, PART_FILES.comic]);
  assert.equal(USERS_FILE, 'users.enc.json');
  const o = await openVault(users, { passphrase: OPTS.passphrase });
  assert.equal(o.via, 'passphrase');
  assert.deepEqual(o.items, []);
  assert.deepEqual(o.parts.notes, { file: 'notes.enc.json', size: files['notes.enc.json'].length });
  assert.deepEqual((await openPart(files['notes.enc.json'], o.key, 'notes')).map((i) => i.name), ['a.md', 'photos/p1.webp']);
  assert.deepEqual((await openPart(files['voice.enc.json'], o.key, 'voice')).map((i) => i.name), ['voice/1-x.m4a']);
  assert.deepEqual((await openPart(files['comic.enc.json'], o.key, 'comic')).map((i) => i.name), ['comic/1-x.json', 'voice/comic/1-x-0.m4a']);
  assert.deepEqual(vaultRecipients(users), [{ type: 'passphrase' }]);
  assert.deepEqual(passkeyRecipients(users), []);
  // the same master key: the key alone opens the users file (proved by its check)
  assert.ok((await openVault(users, { key })).parts);
});

test('v4: a wrong key, a part passed off as another, a damaged part or users file all give the same error', async () => {
  const { text, key } = await sealVault(ITEMS, OPTS);
  const { users, files } = await splitVault(text, key);
  await assert.rejects(openVault(users, { key: new Uint8Array(32) }), new RegExp(NOTES_ERROR));
  await assert.rejects(openVault(users, { passphrase: 'wrong pass phrase' }), new RegExp(NOTES_ERROR));
  await assert.rejects(openPart(files['voice.enc.json'], key, 'notes'), new RegExp(NOTES_ERROR));
  const swapped = JSON.stringify({ ...JSON.parse(files['voice.enc.json']), part: 'notes' }); // renamed: the additional data no longer matches
  await assert.rejects(openPart(swapped, key, 'notes'), new RegExp(NOTES_ERROR));
  await assert.rejects(openPart('not json', key, 'notes'), new RegExp(NOTES_ERROR));
  await assert.rejects(openPart(files['notes.enc.json'], key, 'Bad Name'), new RegExp(NOTES_ERROR));
  const noCheck = JSON.stringify({ ...JSON.parse(users), check: undefined });
  await assert.rejects(openVault(noCheck, OPTS), new RegExp(NOTES_ERROR));
  const badParts = JSON.stringify({ ...JSON.parse(users), parts: { notes: { file: '../x.json', size: 1 } } });
  await assert.rejects(openVault(badParts, OPTS), new RegExp(NOTES_ERROR));
  assert.deepEqual(vaultRecipients(badParts), []);
});

test('v4: ways in change in the small users file only; a part sealed again updates its size; items stay in parts', async () => {
  const { text, key } = await sealVault(ITEMS, OPTS);
  const { users } = await splitVault(text, key);
  const withDevice = await changeVault(users, key, { addPasskey: { id: 'dev-1', name: 'Phone', iv: 'aaaaaaaaaaaaaaaa', wrapped: 'bbbb', cred: 'cred-1' } });
  assert.deepEqual(passkeyRecipients(withDevice).map((r) => [r.id, r.cred]), [['dev-1', 'cred-1']]);
  assert.equal(vaultRecipients(withDevice)[1].cred, 'cred-1');
  const part = await sealPart('notes', ITEMS.slice(0, 1), key);
  const next = await changeVault(withDevice, key, { part: { name: 'notes', file: 'notes.enc.json', size: part.length } });
  assert.equal(JSON.parse(next).parts.notes.size, part.length);
  await assert.rejects(changeVault(next, key, { part: { name: 'notes', file: 'x.txt', size: 1 } }), /version 4/);
  await assert.rejects(changeVault(text, key, { part: { name: 'notes', file: 'notes.enc.json', size: 1 } }), /version 4/);
  await assert.rejects(changeVault(next, key, { items: ITEMS }), /seal the part/);
  await assert.rejects(sealPart('notes', [], key), /part name/);
  await assert.rejects(splitVault(next, key), /only a version 3/);
});

test('v4: a new set of files from items, the in-app code carried over, and where each item goes', async () => {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const { users, files } = await sealFiles({ notes: ITEMS.slice(0, 2), voice: [], comic: ITEMS.slice(3) }, key, OPTS);
  assert.deepEqual(Object.keys(files), ['notes.enc.json', 'comic.enc.json']); // an empty part is left out
  assert.equal((await openVault(users, OPTS)).via, 'passphrase');
  assert.equal(vaultHasTotp(users), false);
  const v3 = await sealVault(ITEMS.slice(0, 1), OPTS);
  const withCode = await changeVault(v3.text, v3.key, { totp: 'JBSWY3DPEHPK3PXP' });
  const split = await splitVault(withCode, v3.key);
  assert.equal(await vaultTotp(split.users, v3.key), 'JBSWY3DPEHPK3PXP');
  assert.equal(needsCode(split.users, 'passphrase'), true);
  const { users: custom } = await sealFiles({ extra: ITEMS.slice(0, 1) }, key, OPTS);
  assert.deepEqual(JSON.parse(custom).parts.extra.file, 'extra.enc.json');
  assert.deepEqual(ITEMS.map(partOf), ['notes', 'notes', 'voice', 'comic', 'comic']);
});
