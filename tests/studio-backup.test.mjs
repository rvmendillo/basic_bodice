// The Studio's backup (story 11.0 G3, G5; spec studio-data): the records stay sealed, the keys open only with the
// passphrase, and restoring merges. Made-up clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey, sealJSON } from '../js/studio/store.js';
import { hlcClock } from '../js/studio/sync.js';
import { backup, readBackup, restoreInto, passkeyOf } from '../js/studio/backup.js';
import { backupKeyFrom } from '../js/backup.js';
import { ARGON2 } from '../js/vault.js';

const made = async () => ({ studio: await newScopeKey(), finance: await newScopeKey(), old: [] });
const PASS = 'correct horse battery', argon2 = { m: 64, t: 1, p: 1 }; // light settings: the real ones (js/vault.js ARGON2) take a second or two

test('a backup: the records stay sealed, the keys open only with the passphrase; restoring keeps what is newer', async () => {
  const keys = await made(), before = await made(), backend = memoryBackend();
  await openStore({ backend, keys: before, device: 'phone', clock: hlcClock('phone') }).create('client', { name: 'Sealed earlier' });
  const ring = { ...keys, old: [before] }, st = openStore({ backend, keys: ring, device: 'phone', clock: hlcClock('phone') });
  const c = await st.create('client', { name: 'Made-up Client' }); await st.create('payment', { amount: '100' }); const gone = await st.create('client', { name: 'Archived one' }); await st.archive(gone.id);
  await assert.rejects(backup(st, ring, 'short'), /at least 10/);
  const text = await backup(st, ring, PASS, { now: '2027-01-10T00:00:00Z', argon2 }), file = JSON.parse(text);
  assert.ok(!text.includes('Made-up') && file.records.length === 4 && file.made.startsWith('2027'));
  assert.deepEqual([file.v, file.lock.pass.kdf.name, file.lock.pass.kdf.m, 'passkey' in file.lock], [2, 'Argon2id', 64, false], 'constitution V: a typed passphrase goes through Argon2id');
  await assert.rejects(readBackup(text, 'wrong passphrase!'), /Wrong passphrase/);
  for (const bad of ['{"x":1}', 'not json', 'null']) await assert.rejects(readBackup(bad, 'x'), /not a Studio backup/);
  await assert.rejects(readBackup(JSON.stringify({ ...file, v: 4 }), PASS), /from a newer version of the app/);
  await assert.rejects(readBackup(JSON.stringify({ ...file, lock: { ...file.lock, pass: { ...file.lock.pass, kdf: { ...file.lock.pass.kdf, m: 2 ** 24 } } } }), PASS), /Wrong passphrase/, 'a damaged file does not ask for absurd work');
  // on a new phone, with keys of its own
  const got = await readBackup(text, PASS), mine = await made(), fresh = openStore({ backend: memoryBackend(), keys: mine, device: 'new', clock: hlcClock('new') });
  assert.deepEqual(await restoreInto(fresh, got), { restored: 4, unread: 0 });
  assert.equal((await fresh.get(c.id)).name, 'Made-up Client'); assert.equal((await fresh.get(gone.id)).archived, true, 'archived stays archived');
  assert.equal((await fresh.list('client')).length, 2); assert.equal(await fresh.waiting(), 4, 'what it brought back goes to the other devices too');
  await fresh.update(c.id, { name: 'Made-up Renamed' });
  assert.equal((await restoreInto(fresh, got)).restored, 0, 'an older backup never undoes newer work'); assert.equal((await fresh.get(c.id)).name, 'Made-up Renamed');
});
test('a backup without the money keys holds none; a record nothing opens is counted; one from before 1.54 keeps what was archived', async () => {
  const keys = await made(), backend = memoryBackend(), st = openStore({ backend, keys }); await st.create('client', { name: 'A' }); await st.create('payment', { amount: '1' });
  const lite = await readBackup(await backup(openStore({ backend, keys: { studio: keys.studio } }), { studio: keys.studio }, PASS, { argon2 }), PASS);
  assert.ok(!lite.keys.finance && !lite.keys.old.length); const to = openStore({ keys: await made() }); assert.deepEqual(await restoreInto(to, lite), { restored: 1, unread: 1 });
  const old = { id: 'old', type: 'client', scope: 'studio', v: 2, hlc: '000000000005000-000000-phone', created: '2026-12-01T00:00:00.000Z', archived: true };
  old.body = await sealJSON(keys.studio, 'client:old', { name: 'From 1.53' });
  assert.equal((await restoreInto(to, { keys, records: [old] })).restored, 1); const x = await to.get('old'); assert.deepEqual([x.name, x.archived, x.created], ['From 1.53', true, old.created]);
});
test('the passkey that opens the app opens the backup: alone, or with a passphrase as well (story 11.8)', async () => {
  const keys = await made(), st = openStore({ keys }), key = await backupKeyFrom(new Uint8Array(32).fill(7)), other = await backupKeyFrom(new Uint8Array(32).fill(8)), face = { id: 'made-up-passkey', key }; await st.create('client', { name: 'Made-up Client' });
  const alone = await backup(st, keys, '', { face }), file = JSON.parse(alone); assert.deepEqual([file.v, passkeyOf(alone), 'pass' in file.lock], [3, 'made-up-passkey', false], 'a version that knows no passkey says that the file is newer');
  assert.equal((await readBackup(alone, '', key)).records.length, 1); await assert.rejects(readBackup(alone, '', other), /That passkey does not open this backup\./); await assert.rejects(readBackup(alone, PASS), /This backup has no passphrase: it opens with the Face ID passkey it was saved with\./);
  const both = await backup(st, keys, PASS, { face, argon2 }); assert.deepEqual([JSON.parse(both).v, passkeyOf(both)], [2, 'made-up-passkey'], 'and with a passphrase the versions before open it too'); assert.equal((await readBackup(both, PASS)).records.length, 1); assert.equal((await readBackup(both, '', key)).records.length, 1);
  await assert.rejects(backup(st, keys, 'short', { face }), /at least 10/); await assert.rejects(backup(st, keys, ''), /at least 10/); assert.equal(passkeyOf(await backup(st, keys, PASS, { argon2 })), null); assert.equal(passkeyOf('not json'), null);
});
/** A file saved by the live 1.53.1 (its own code, made-up records): PBKDF2, no keys of the older ones, no owner's pair. */
const V1 = '{"v":1,"kind":"tdr-studio-backup","made":"2026-12-26T00:00:00.000Z","iter":600000,"salt":"LIWMTrhaLk8Pl5MTJB2IEg==","iv":"ORnykDnljTynhN3V","keys":"2SlnhveEGUxez+stOXT4PJ1vvJwD4PG/Hcb+6y+K72HKCx4fne2ia4SN+IPo4zGWDAMUMs1nGj2CGIxDJVvtHiSRdKt7Si1fIz4Pho+eOYs0j0Ip+UOUMTsd1P3QYYKpRI/YpVB/3jd7AW1+xxZxvclYs388qMaryHw3MqF/hjpz1Q==","records":[{"id":"16e7109d-8336-48ef-866d-bf6fac9fa392","type":"client","scope":"studio","v":2,"hlc":"001798385075883-000000-phone","created":"2026-12-27T15:24:35.881Z","updated":"2026-12-27T15:24:35.883Z","archived":false,"body":{"iv":"iW7T5DKB2XRQnLSK","ct":"u9qocIBagkDGniP8TsGVRx/eusZ7DOVeF8F1kAgdfCDZQ5+nw/k26alQQBnSEuRCJUx1nkVgUUAlvVLXvJ7bt4Wigyt9bIulmJVEp+A7AmWB/GLL3DJxbMnMjYTF0s9gycUmubTEPc4cd5HW15SOTcowd/9LyzDF1gjTbK15S7xmsnzJEFMvorxYJAa/"}},{"id":"f414581a-0afb-4afe-b5b6-3f5092a12546","type":"payment","scope":"finance","v":1,"hlc":"001798385075883-000001-phone","created":"2026-12-27T15:24:35.883Z","updated":"2026-12-27T15:24:35.883Z","archived":false,"body":{"iv":"IN2uIN0PRJe67FRO","ct":"1aTxURqTgIWP1FDyFppCoTc8qHPYtxEScwMBvyDp/zuOvTUlymwX/FI+c9mHcWhcvqGvt3PWxU9zzOssNgXPQ6brqaRZx+rJfCapnEkO1Daz"}}]}';
test('a backup from before 1.54.0 (PBKDF2) still opens and restores', async () => {
  await assert.rejects(readBackup(V1, 'another passphrase'), /Wrong passphrase/);
  const got = await readBackup(V1, PASS), to = openStore({ keys: await made(), device: 'new', clock: hlcClock('new') });
  assert.equal(got.back, null, 'it cannot make a new phone the owner'); assert.deepEqual(got.keys.old, []);
  assert.deepEqual(await restoreInto(to, got), { restored: 2, unread: 0 });
  assert.deepEqual((await to.list('client')).map((c) => [c.name, c.phone]), [['Made-up Client', '111']]); assert.equal((await to.list('payment'))[0].amount, '100');
});
test('the app makes the backup with the full Argon2id settings', async () => {
  const keys = await made(), file = JSON.parse(await backup(openStore({ keys }), keys, PASS)), { m, t, p } = file.lock.pass.kdf;
  assert.deepEqual({ m, t, p }, { ...ARGON2 });
});
