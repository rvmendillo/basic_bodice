// Integration (made-up notes only): the notes file through its whole life, and a device's data through backup.
// seal -> add a way in -> re-seal with the voice (same key) -> open by each way in -> book pages, voices and drawings;
// profiles -> backup -> restore -> the same pattern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sealVault, openVault, changeVault, vaultRecipients } from '../../js/vault.js';
import { bookChapters, bookPages, speakable, voiceName, VOICE_TYPE } from '../../js/ebook.js';
import { DEFAULTS, compute } from '../../js/calc.js';
import { computeSkirt } from '../../js/skirt.js';
import { buildOps } from '../../js/draw.js';
import { defaultData, makeProfile } from '../../js/profiles.js';
import { makeBackup, readBackup, restoreInto } from '../../js/backup.js';

const b64 = (s) => Buffer.from(s).toString('base64');
const MD = ['# Demo', '', 'Intro.', '', '## 1. Basic Bodice Block', '', '**1. Square** (app step 1): Draw it 8 4/8 by 19 2/8.',
  '', '**2.** (app step 2): Mark NCB 4/8 in.', '', '## 2. Basic Skirt Block', '', '**1.** (app step 1) Square: 22 × 19 2/8.', '', '## 3. Waist Band', '',
  '**Length** (app step WB1): 4/8 + 6/8 + waist + 4/8.'].join('\n');
const FAST = { argon2: { m: 64, t: 1, p: 1 } };

test('notes file: sealed, given a second way in, voiced under the same key; every way in opens the whole book', async () => {
  const notes = { name: 'n.md', caption: 'Notes', type: 'text/markdown', data: b64(MD) };
  const { text, key } = await sealVault([notes], { passphrase: 'demo-pass-1', ...FAST });
  const withRecovery = await changeVault(text, key, { strict: 'demo-recovery-2' }, FAST); // strict mode: the recovery code replaces the passphrase
  assert.deepEqual(vaultRecipients(withRecovery).map((r) => r.type), ['recovery']);

  const titles = (c) => Object.fromEntries(c.steps.map((s) => [s.n, s.title]));
  const chapters = bookChapters(MD, { bodice: titles(compute({ ...DEFAULTS })), skirt: titles(computeSkirt({ ...DEFAULTS })) });
  const pages = bookPages(chapters);
  const voices = pages.map((p) => ({ name: voiceName(p.id), caption: p.title, type: VOICE_TYPE, data: b64(speakable(p.md)) })); // text stands in for audio
  const voiced = await changeVault(withRecovery, key, { items: [notes, ...voices] });
  assert.deepEqual(JSON.parse(voiced).recipients, JSON.parse(withRecovery).recipients, 'no way in changed');

  for (const how of [{ passphrase: 'demo-recovery-2' }, { key }]) {
    const { items } = await openVault(voiced, how);
    const md = Buffer.from(items.find((i) => i.type === 'text/markdown').data, 'base64').toString();
    const book = bookPages(bookChapters(md, { bodice: titles(compute({ ...DEFAULTS })), skirt: titles(computeSkirt({ ...DEFAULTS })) }));
    assert.deepEqual(book.map((p) => p.id), pages.map((p) => p.id));
    const voice = new Map(items.filter((i) => i.type === VOICE_TYPE).map((i) => [i.name, Buffer.from(i.data, 'base64').toString()]));
    for (const p of book) {
      assert.equal(voice.get(voiceName(p.id)), speakable(p.md), `${p.id} has its own voice`);
      if (!p.step) continue;
      const c = p.garment === 'skirt' ? computeSkirt({ ...DEFAULTS }, {}) : compute({ ...DEFAULTS }, {});
      assert.ok(c.steps.some((s) => s.n === p.step), `${p.garment} has step ${p.step}`);
      assert.ok(buildOps(c, { upto: p.step }).some((o) => o.stroke === '#ff9500'), `${p.id} draws new lines`);
    }
  }
  await assert.rejects(openVault(voiced, { passphrase: 'demo-pass-1' }), /Wrong passphrase/, 'the replaced passphrase no longer opens it');
});

test('device data: profiles to a backup and back, added or replacing, give the same patterns', async () => {
  const mine = { ...defaultData(), profiles: [makeProfile('Ana Cruz', { ...DEFAULTS, bust: 38 }), { ...makeProfile('Bea Lim', DEFAULTS), garment: 'skirt' }] };
  const file = await makeBackup(mine, 'backup-pass-1', FAST);
  assert.ok(!file.includes('Ana Cruz') && !file.includes('Bea Lim'), 'names are encrypted (a space never appears in base64)');
  const back = await readBackup(file, 'backup-pass-1');
  const draft = (p) => (p.garment === 'skirt' ? computeSkirt : compute)(p.m, {});
  assert.deepEqual(back.profiles.map((p) => draft(p).pts), mine.profiles.map((p) => draft(p).pts));
  const added = restoreInto(back, back, 'add');
  assert.deepEqual(added.profiles.map((p) => p.name), ['Ana Cruz', 'Bea Lim', 'Ana Cruz (2)', 'Bea Lim (2)']);
  assert.equal(restoreInto(mine, back, 'replace'), back);
  await assert.rejects(readBackup(file, 'wrong-pass-1'), /Wrong passphrase/);
});
