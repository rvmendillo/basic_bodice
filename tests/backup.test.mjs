import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, readBackup, restoreInto, BACKUP_ERROR } from '../js/backup.js';
import { defaultData, makeProfile } from '../js/profiles.js';
import { readable } from './helpers/plain.mjs';

const FAST = { argon2: { m: 64, t: 1, p: 1 } };

test('backup: round trip; wrong passphrase, wrong kind and junk are refused; never Face ID', async () => {
  const data = defaultData();
  data.profiles[0].name = 'Ana';
  const text = await makeBackup(data, 'backup-pass-1', FAST);
  const o = JSON.parse(text);
  assert.equal(o.kind, 'bodice-backup'); assert.match(o.at, /^\d{4}-\d\d-\d\d$/); assert.equal(o.passkey, undefined);
  assert.deepEqual(readable(text, 'Ana'), [], 'encrypted');
  assert.equal((await readBackup(text, 'backup-pass-1')).profiles[0].name, 'Ana');
  for (const [t, p] of [[text, 'wrong-pass-1'], ['not json', 'x'], [JSON.stringify({ ...o, kind: 'other' }), 'backup-pass-1'], [JSON.stringify({ ...o, v: 2 }), 'backup-pass-1'], ['null', 'x']]) {
    await assert.rejects(readBackup(t, p), new RegExp(BACKUP_ERROR.replace(/[.,]/g, '.')));
  }
  await assert.rejects(makeBackup(data, 'short', FAST), /at least 8 characters/);
});

test('restore: replace takes the backup; add keeps names unique with new ids', () => {
  const cur = defaultData(); cur.profiles[0].name = 'Ana';
  const back = defaultData(); back.profiles = [makeProfile('Ana'), makeProfile('Bea')];
  assert.equal(restoreInto(cur, back, 'replace'), back);
  const merged = restoreInto(cur, back, 'add');
  assert.deepEqual(merged.profiles.map((p) => p.name), ['Ana', 'Ana (2)', 'Bea']);
  assert.equal(new Set(merged.profiles.map((p) => p.id)).size, 3);
});
