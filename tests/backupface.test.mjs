// 1.36.0: backups with no passphrase, opened by the Face ID of the synced passkey (its app lock secret), and the
// automatic ones kept on this device. Made-up data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { backupKeyFrom, makeFaceBackup, readFaceBackup, readBackup, backupInfo, keepAutoBackup, autoBackups, dropAutoBackups, KEEP, AUTO_KEY,
  BACKUP_ERROR, FACE_BACKUP_ERROR, makeBackup } from '../js/backup.js';
import { defaultData } from '../js/profiles.js';
import { readJSON, removeKey } from '../js/store.js';

const prf2 = new Uint8Array(32).fill(3), other = new Uint8Array(32).fill(4);

test('a Face ID backup: the same passkey (any device) opens it; another passkey or none does not', async () => {
  const data = defaultData();
  data.profiles[0].name = 'Made-up client';
  const key = await backupKeyFrom(prf2);
  assert.deepEqual(await backupKeyFrom(prf2), key, 'the same Face ID secret gives the same key, on any device');
  const text = await makeFaceBackup(data, key, 'cred-1');
  assert.ok(!text.includes('Made-up client'), 'no plain data in the file');
  assert.deepEqual(backupInfo(text), { v: 2, at: JSON.parse(text).at, face: 'cred-1' });
  assert.equal((await readFaceBackup(text, key)).profiles[0].name, 'Made-up client');
  await assert.rejects(readFaceBackup(text, await backupKeyFrom(other)), new RegExp(BACKUP_ERROR));
  await assert.rejects(readFaceBackup(text, null), { message: FACE_BACKUP_ERROR });
  await assert.rejects(readBackup(text, 'any passphrase'), { message: FACE_BACKUP_ERROR }, 'a passphrase does not open it');
  await assert.rejects(readFaceBackup('{"v":2}', key), new RegExp(BACKUP_ERROR));
  assert.equal(backupInfo('not json'), null);
  assert.equal(backupInfo(JSON.stringify({ kind: 'other', v: 2 })), null);
  assert.equal(backupInfo(await makeBackup(data, 'made-up-pass-1', { argon2: { m: 64, t: 1, p: 1 } })).face, null);
});

test('automatic backups: newest first, at most KEEP per user, only ciphertext kept; removed with the user', async () => {
  removeKey(AUTO_KEY);
  const key = await backupKeyFrom(prf2);
  for (let i = 0; i < KEEP + 2; i++) keepAutoBackup('u1', await makeFaceBackup(defaultData(), key, 'cred-1'));
  keepAutoBackup('u2', await makeFaceBackup(defaultData(), key, 'cred-2'));
  assert.equal(autoBackups('u1').length, KEEP);
  assert.equal(autoBackups('u2').length, 1);
  assert.deepEqual(autoBackups('nobody'), []);
  assert.ok(autoBackups('u1').every((b) => backupInfo(b.text)?.face === 'cred-1' && b.at));
  dropAutoBackups('u1'); dropAutoBackups('nobody');
  assert.deepEqual(autoBackups('u1'), []);
  assert.deepEqual(Object.keys(readJSON(AUTO_KEY)), ['u2']);
  keepAutoBackup('u3', 'not a backup');
  assert.ok(autoBackups('u3')[0].at, 'a date even for an odd entry');
});
