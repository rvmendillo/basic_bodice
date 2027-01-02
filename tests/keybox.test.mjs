// Key pairs that stay (story 11.3; spec studio-data): kept as bytes under an AES key, they are still there where a browser
// loses an X25519 key kept in IndexedDB (Safari). A store that loses them stands in for it; the real one is in the browser tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPair, keepPair, openPair, freshPair } from '../js/keybox.js';
import { newKeyPair, newRender, makeStudioKey, url64, seal, open, openRender } from '../js/studio.js';
import { backup, backupPair, readBackup } from '../js/studio/backup.js';
import { memoryKv } from '../js/studio/link.js';
import { openStore, newScopeKey } from '../js/studio/store.js';
import { safariKv, holdsX25519 } from './helpers/safari.mjs';

const text = (b) => new TextDecoder().decode(b), bytes = (s) => new TextEncoder().encode(s);
const works = async (pair) => text(await open(await seal(pair.publicRaw, bytes('made-up'), 't'), pair.privateKey, pair.publicRaw, 't')) === 'made-up';

test('a new pair is kept without a key Safari loses, and nothing of it can be read from the record', async () => {
  const kept = await newPair();
  assert.ok(!holdsX25519(kept)); assert.equal(kept.key.extractable, false); await assert.rejects(crypto.subtle.exportKey('raw', kept.key));
  const pair = await openPair(kept); assert.equal(pair.privateKey.extractable, false); assert.ok(await works(pair)); assert.deepEqual(pair.publicRaw, kept.publicRaw);
  const again = await newPair(); assert.notDeepEqual(again.publicRaw, kept.publicRaw);
  for (const bad of [null, undefined, {}, { ...kept, publicRaw: again.publicRaw }, { ...kept, key: again.key }, { ...kept, ct: kept.ct.slice(1) }]) assert.equal(await openPair(bad), null, 'changed or lost: none');
});
test('in a store that loses such keys, as Safari\'s does: the pairs of before are gone, the ones kept this way stay', async () => {
  const box = safariKv(), old = await newKeyPair(), kept = await newPair();
  await box.put('old', old); await box.put('pair', kept); await box.put('back', { id: 'b', root: null, pair: await newPair() });
  assert.equal(await openPair(await box.get('old')), null); assert.ok(await works(await openPair(await box.get('pair')))); assert.ok(await works(await openPair((await box.get('back')).pair)));
  const chrome = memoryKv(); await chrome.put('pair', old); assert.ok(await works(await openPair(await chrome.get('pair'))), 'where a browser kept it, a pair from before is used as it is');
});
test('the one-time key of a render, and the key in a backup, are kept this way too', async () => {
  const own = await newRender(); assert.ok(!holdsX25519(own)); await assert.rejects(openRender(await seal(own.reply.publicRaw, bytes('x'), 'another use'), own.reply), /cannot be opened here/);
  await assert.rejects(openRender('{}', null), /cannot be opened here/, 'a lost key is said the same way');
  const k = await makeStudioKey(); assert.ok(await works(await openPair(await keepPair({ x: url64(k.publicRaw), d: k.secret }, k.publicRaw))));
  const keys = { studio: await newScopeKey(), finance: await newScopeKey() }, file = { ...await backupPair(), root: { x: 'x', y: 'y' } };
  const got = await readBackup(await backup(openStore({ keys }), keys, 'correct horse battery', { back: file, argon2: { m: 64, t: 1, p: 1 } }), 'correct horse battery');
  assert.ok(!holdsX25519(got.back)); const pair = await openPair(got.back.pair); assert.ok(await works(pair)); assert.deepEqual(pair.publicRaw, file.publicRaw);
});

test('a pair that the browser fails to make is made again; one that never works says why', async () => {
  const real = crypto.subtle.generateKey, fail = (times) => { let n = 0; crypto.subtle.generateKey = async (...a) => { if (n++ < times) throw new DOMException('made-up', 'OperationError'); return real.apply(crypto.subtle, a); }; return () => n; };
  try {
    const tried = fail(3), kept = await newPair(); assert.equal(tried(), 5, 'the pair at the fourth try, then the key it is kept under'); assert.ok((await openPair(kept)).privateKey);
    fail(9); await assert.rejects(freshPair(), { name: 'OperationError' });
  } finally { delete crypto.subtle.generateKey; if (crypto.subtle.generateKey !== real) crypto.subtle.generateKey = real; }
});
