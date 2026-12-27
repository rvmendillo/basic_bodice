import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sealNotes, sealVault, openNotes, openVault, changeVault, vaultRecipients, passkeyRecipients, bytesToB64, b64ToBytes, NOTES_ERROR, ARGON2 } from '../js/vault.js';

const FAST = { iterations: 1000 };
// Synthetic 2 x 2 px images (never photos of the notes).
const BLUE = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGPgavnP1fKfAUIBACemBjWdsuIRAAAAAElFTkSuQmCC';
const PINK = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4bx7/3zyeAUIBAC7aBlWryt2SAAAAAElFTkSuQmCC';
const ITEMS = [
  { name: '01 Bodice.png', caption: '01 Bodice', type: 'image/png', data: BLUE },
  { name: 'Ärmel – ½ “dart” 👗.webp', caption: 'Ärmel – ½ “dart” 👗', type: 'image/webp', data: PINK },
];
const MD = '# Sample notes\n\n- **12 3/4** ½ “dart” 👗\n';
const refused = (p) => assert.rejects(p, (e) => e instanceof Error && e.message === NOTES_ERROR);
/** Files for the script: photos, typed notes, and a file it skips. */
const FILES = {
  '10 Sleeve.PNG': Buffer.from(PINK, 'base64'), '2 Back.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xd9]), '3 Front.webp': Buffer.from('RIFF', 'latin1'),
  '00 Class notes (typed).md': Buffer.from(MD, 'utf8'),
};
const SCRIPT = fileURLToPath(new URL('../scripts/notes-vault.mjs', import.meta.url));
const script = (args, passphrase) => spawnSync(process.execPath, [SCRIPT, ...args], { env: { ...process.env, NOTES_PASSPHRASE: passphrase }, encoding: 'utf8' });

/** Vault text around any plaintext, so the checks made after decryption can be reached. */
async function sealRaw(plain, passphrase, v = 1) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const bytes = typeof plain === 'string' ? new TextEncoder().encode(plain) : plain;
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return JSON.stringify({ v, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 1000, salt: bytesToB64(salt) }, iv: bytesToB64(iv), data: bytesToB64(data) });
}

test('vault: round trip keeps names, unicode captions, types and image bytes', async () => {
  const text = await sealNotes(ITEMS, 'e2e-pass', FAST);
  assert.deepEqual(await openNotes(text, 'e2e-pass'), ITEMS);
});

test('vault: typed notes (text/markdown, UTF-8 as base64) round-trip with the photos', async () => {
  const md = { name: '00 Class notes (typed).md', caption: '00 Class notes (typed)', type: 'text/markdown', data: bytesToB64(new TextEncoder().encode(MD)) };
  const got = await openNotes(await sealNotes([md, ...ITEMS], 'pw', FAST), 'pw');
  assert.deepEqual(got, [md, ...ITEMS]);
  assert.equal(new TextDecoder().decode(b64ToBytes(got[0].data)), MD);
  await assert.rejects(sealNotes([{ ...md, type: 'text/html' }], 'pw', FAST), TypeError);
});

test('vault: the sealed text holds no readable image or caption, only base64 of AES-GCM ciphertext', async () => {
  const text = await sealNotes(ITEMS, 'pw', FAST);
  const o = JSON.parse(text);
  assert.deepEqual(Object.keys(o), ['v', 'recipients', 'iv', 'data']);
  assert.equal(o.v, 3);
  const [r] = o.recipients;
  assert.deepEqual(Object.keys(r), ['type', 'kdf', 'iv', 'wrapped']);
  assert.deepEqual(r.kdf, { name: 'PBKDF2', hash: 'SHA-256', iterations: 1000, salt: r.kdf.salt });
  assert.deepEqual([r.type, b64ToBytes(r.kdf.salt).length, b64ToBytes(r.iv).length, b64ToBytes(r.wrapped).length], ['passphrase', 16, 12, 32 + 16]);
  assert.equal(b64ToBytes(o.iv).length, 12);
  // ciphertext of [4-byte length][header JSON][the files' raw bytes], plus the 16-byte GCM tag: base64 applied only once
  const head = new TextEncoder().encode(JSON.stringify({ items: ITEMS.map(({ name, caption, type, data }) => ({ name, caption, type, size: b64ToBytes(data).length })) }));
  assert.equal(b64ToBytes(o.data).length, 4 + head.length + ITEMS.reduce((n, it) => n + b64ToBytes(it.data).length, 0) + 16);
  for (const it of ITEMS) for (const s of [it.name, it.caption, it.data, it.data.slice(0, 12)]) assert.ok(!text.includes(s), s);
  for (const s of ['{"items"', '"caption"', 'iVBORw0KGgo', 'image/png']) assert.ok(!Buffer.from(b64ToBytes(o.data)).includes(s), s); // 8+ bytes: never by chance
});

test('vault: a fresh data key, salt and IV on every seal', async () => {
  const [a, b] = await Promise.all([sealVault(ITEMS, { passphrase: 'pw', ...FAST }), sealVault(ITEMS, { passphrase: 'pw', ...FAST })]);
  const [oa, ob] = [JSON.parse(a.text), JSON.parse(b.text)];
  assert.notDeepEqual(a.key, b.key);
  assert.notEqual(oa.recipients[0].kdf.salt, ob.recipients[0].kdf.salt);
  assert.notEqual(oa.iv, ob.iv);
  assert.notEqual(oa.data, ob.data);
});

test('vault: Argon2id (64 MiB, 3 passes, 1 lane) by default; PBKDF2 secrets still seal and open', async () => {
  assert.deepEqual(ARGON2, { m: 65536, t: 3, p: 1 });
  const text = await sealNotes(ITEMS.slice(0, 1), 'pw');
  const k = JSON.parse(text).recipients[0].kdf;
  assert.deepEqual([k.name, k.m, k.t, k.p, b64ToBytes(k.salt).length], ['Argon2id', 65536, 3, 1, 16]);
  assert.deepEqual(await openNotes(text, 'pw'), ITEMS.slice(0, 1));
  await refused(openNotes(text, 'wrong'));
  const old = await sealNotes(ITEMS, 'pw', { iterations: 600000 });
  assert.deepEqual(JSON.parse(old).recipients[0].kdf.name, 'PBKDF2');
  assert.deepEqual(await openNotes(old, 'pw'), ITEMS);
});

test('vault: Argon2id settings are bounded, when sealing and when opening a damaged file', async () => {
  const small = { m: 64, t: 1, p: 1 };
  const text = await sealNotes(ITEMS, 'pw', { argon2: small });
  assert.deepEqual(await openNotes(text, 'pw'), ITEMS);
  const o = JSON.parse(text);
  const withKdf = (kdf) => JSON.stringify({ ...o, recipients: [{ ...o.recipients[0], kdf: { ...o.recipients[0].kdf, ...kdf } }] });
  for (const bad of [{ m: 262145 }, { m: 7 }, { t: 0 }, { t: 11 }, { p: 0 }, { p: 5 }, { m: 1.5 }, { t: '1' }]) {
    await refused(openNotes(withKdf(bad), 'pw'));
    await assert.rejects(sealNotes(ITEMS, 'pw', { argon2: { ...small, ...bad } }), RangeError);
  }
  await refused(openNotes(withKdf({ m: 128 }), 'pw')); // a changed setting gives another key
});

test('vault: wrong passphrase decrypts nothing (V2)', async () => {
  const text = await sealNotes(ITEMS, 'right', FAST);
  for (const p of ['wrong', '', 'Right', 'right ', undefined]) await refused(openNotes(text, p));
});

test('vault: the passphrase is compared in one Unicode form (NFC)', async () => {
  const nfc = 'caf\u00e9', nfd = 'cafe\u0301'; // the same word in two Unicode forms (escapes: an editor must not merge them)
  assert.notEqual(nfc, nfd);
  const text = await sealNotes(ITEMS, nfd, FAST);
  assert.deepEqual(await openNotes(text, nfc), ITEMS);
});

test('vault: damaged or unknown files give the same message (V3)', async () => {
  const text = await sealNotes(ITEMS, 'pw', FAST);
  const o = JSON.parse(text);
  const edit = (fn) => { const c = structuredClone(o); fn(c); return JSON.stringify(c); };
  const r = (fn) => edit((c) => fn(c.recipients[0]));
  const flip = (b64, i) => { const x = b64ToBytes(b64); x[i] ^= 1; return bytesToB64(x); };
  const damaged = [
    '', 'not json', 'null', '[]', '{}', text.slice(0, -10),
    edit((c) => { c.v = 4; }), edit((c) => { delete c.v; }), edit((c) => { c.v = '3'; }), edit((c) => { c.v = 2; }),
    edit((c) => { delete c.recipients; }), edit((c) => { c.recipients = [null]; }), edit((c) => { c.recipients = []; }),
    r((x) => { x.type = 'other'; }), r((x) => { delete x.kdf; }), r((x) => { x.kdf.name = 'scrypt'; }), r((x) => { x.kdf.hash = 'SHA-1'; }),
    r((x) => { x.kdf.iterations = 0; }), r((x) => { x.kdf.iterations = 1e9; }), r((x) => { x.kdf.iterations = 1001; }),
    r((x) => { x.kdf.salt = flip(x.kdf.salt, 3); }), r((x) => { x.iv = flip(x.iv, 5); }), r((x) => { x.wrapped = flip(x.wrapped, 0); }),
    r((x) => { delete x.wrapped; }), edit((c) => { c.recipients.push({ type: 'passkey', id: 'x', iv: 'AAAA', wrapped: 'AAAA' }); }), edit((c) => { c.recipients.push({ type: 'passkey', id: 'x', name: 'n', iv: 'AAAA', wrapped: 'AAAA', pin: { name: 'Argon2id', m: 1e9, t: 3, p: 1 } }); }),
    edit((c) => { c.iv = bytesToB64(new Uint8Array(16)); }), edit((c) => { c.iv = '!!!!'; }), edit((c) => { c.data = 'a'; }),
    edit((c) => { c.iv = flip(c.iv, 5); }),
    edit((c) => { c.data = flip(c.data, 0); }), // a changed byte of the ciphertext
    edit((c) => { c.data = flip(c.data, b64ToBytes(c.data).length - 1); }), // ... of the tag
    edit((c) => { c.data = bytesToB64(b64ToBytes(c.data).subarray(1)); }), // a byte missing
  ];
  for (const t of damaged) await refused(openNotes(t, 'pw'));
  assert.deepEqual(await openNotes(text, 'pw'), ITEMS, 'the original still opens');
});

test('vault: decrypted content of the wrong shape is refused (V3); extra fields are dropped', async () => {
  const shapes = [
    'not json', '{}', '{"items":[]}', '{"items":"x"}', '{"items":[null]}',
    JSON.stringify({ items: [{ ...ITEMS[0], type: 'text/html' }] }),
    JSON.stringify({ items: [{ ...ITEMS[0], data: 'not base64!' }] }),
    JSON.stringify({ items: [{ ...ITEMS[0], data: 'abc' }] }),
    JSON.stringify({ items: [{ ...ITEMS[0], data: '' }] }), // an empty file is no photo
    JSON.stringify({ items: [{ ...ITEMS[0], caption: 5 }] }),
    JSON.stringify({ items: [{ ...ITEMS[0], name: null }] }),
    new Uint8Array([0xff, 0xfe, 0x7b]), // not UTF-8
  ];
  for (const p of shapes) await refused(openNotes(await sealRaw(p, 'pw'), 'pw'));
  const extra = await sealRaw(JSON.stringify({ items: [{ ...ITEMS[0], extra: 1 }], more: true }), 'pw');
  assert.deepEqual(await openNotes(extra, 'pw'), [ITEMS[0]]);
});

test('vault: sealNotes refuses what the app could not open', async () => {
  for (const items of [[], 'x', null, [null], [{ ...ITEMS[0], type: 'image/gif' }], [{ ...ITEMS[0], data: '***' }], [{ ...ITEMS[0], data: '' }], [{ ...ITEMS[0], caption: undefined }]]) {
    await assert.rejects(sealNotes(items, 'pw', FAST), TypeError);
  }
  for (const p of ['', undefined, 42]) await assert.rejects(sealNotes(ITEMS, p, FAST), TypeError);
  for (const iterations of [0, -1, 1.5, 1e8, '1000']) await assert.rejects(sealNotes(ITEMS, 'pw', { iterations }), RangeError);
});

test('vault: base64 in chunks for large arrays, every byte value', () => {
  const big = new Uint8Array(300000).map((_, i) => (i * 31 + (i >> 8)) & 255);
  const b = bytesToB64(big);
  assert.equal(b, Buffer.from(big).toString('base64'));
  assert.deepEqual(b64ToBytes(b), big);
  assert.equal(bytesToB64(new Uint8Array(0)), '');
  assert.throws(() => b64ToBytes('a'));
});

test('notes-vault script: seals photos and markdown sorted by name, captions from file names; refuses no passphrase, no files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bodice-notes-'));
  const out = join(dir, 'sealed', 'notes.enc.json');
  const pass = 'unit-test-passphrase';
  try {
    let r = script([], pass);
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Usage/);
    r = script([dir, out], '');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /NOTES_PASSPHRASE/);
    r = script([join(dir, 'missing'), out], pass);
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Cannot read the folder/);
    writeFileSync(join(dir, 'notes.txt'), 'not a photo');
    r = script([dir, out], pass);
    assert.notEqual(r.status, 0); assert.match(r.stderr, /No jpg, png, webp or md files/);
    for (const [name, bytes] of Object.entries(FILES)) writeFileSync(join(dir, name), bytes);
    r = script([dir, out], pass);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Sealed 4 files \(3 photos, 1 markdown\)/);
    assert.ok(!(r.stdout + r.stderr).includes(pass), 'the passphrase is never printed');
    const text = readFileSync(out, 'utf8');
    for (const s of ['10 Sleeve', '2 Back', '3 Front', 'Class notes (typed)', PINK.slice(0, 12)]) assert.ok(!text.includes(s), s); // spaces: never in base64
    const got = await openNotes(text, pass);
    // captions drop the sort number: it only orders the files
    assert.deepEqual(got.map((i) => [i.name, i.caption, i.type]), [['00 Class notes (typed).md', 'Class notes (typed)', 'text/markdown'],
      ['2 Back.jpg', 'Back', 'image/jpeg'], ['3 Front.webp', 'Front', 'image/webp'], ['10 Sleeve.PNG', 'Sleeve', 'image/png']]);
    assert.match(r.stderr, /^Skipped \(only jpg, png, webp and md are sealed\): notes\.txt$/m, 'files it does not seal are listed');
    assert.ok(!existsSync(`${out}.tmp`), 'written to a temporary file, then renamed');
    assert.equal(new TextDecoder().decode(b64ToBytes(got[0].data)), MD);
    assert.equal(got[3].data, PINK);
    assert.equal(JSON.parse(text).recipients[0].kdf.name, 'Argon2id');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('notes-vault script --open: writes every item back byte-identical, for sealing again with a new passphrase', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bodice-notes-'));
  const src = join(dir, 'src'), back = join(dir, 'back'), again = join(dir, 'again.json'), vault = join(dir, 'notes.enc.json');
  try {
    mkdirSync(src);
    for (const [name, bytes] of Object.entries(FILES)) writeFileSync(join(src, name), bytes);
    assert.equal(script([src, vault], 'old-pass').status, 0);
    let r = script(['--open', vault, back], 'old-pass');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Wrote 4 files/);
    assert.ok(!(r.stdout + r.stderr).includes('old-pass'), 'the passphrase is never printed');
    assert.deepEqual(readdirSync(back).sort(), Object.keys(FILES).sort());
    for (const [name, bytes] of Object.entries(FILES)) assert.ok(readFileSync(join(back, name)).equals(Buffer.from(bytes)), name);
    // re-key: seal what came back with a new passphrase; the old one no longer opens it
    assert.equal(script([back, again], 'new-pass').status, 0);
    assert.equal(script(['--open', again, join(dir, 'back2')], 'old-pass').stderr.trim(), NOTES_ERROR);
    assert.equal(script(['--open', again, join(dir, 'back2')], 'new-pass').status, 0);
    // refused: a wrong passphrase, a missing vault, too few arguments, plain files inside the repository
    r = script(['--open', vault, join(dir, 'x')], 'wrong');
    assert.notEqual(r.status, 0); assert.equal(r.stderr.trim(), NOTES_ERROR);
    r = script(['--open', join(dir, 'missing.json'), join(dir, 'x')], 'old-pass');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Cannot read the vault/);
    r = script(['--open', vault], 'old-pass');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Usage/);
    r = script(['--open', vault, back], 'old-pass'); // back already holds the files
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Use an empty folder/);
    const inRepo = fileURLToPath(new URL('../notes-out-test', import.meta.url));
    r = script(['--open', vault, inRepo], 'old-pass');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /outside the repository or into notes-private/);
    assert.ok(!existsSync(inRepo), 'nothing written inside the repository');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('notes-vault script --open: refuses an item without a usable file name', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bodice-notes-'));
  try {
    writeFileSync(join(dir, 'v.json'), await sealNotes([{ ...ITEMS[0], name: '..' }], 'pw', FAST));
    const r = script(['--open', join(dir, 'v.json'), join(dir, 'out')], 'pw');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /without a usable file name/);
    assert.ok(!existsSync(join(dir, 'out')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the committed notes files are only base64 of AES-GCM ciphertext (structure only, never decrypted)', () => {
  const read = (f) => readFileSync(new URL(`../notes/${f}`, import.meta.url), 'utf8');
  // The users file (vault v4): the ways in, each a wrapped key; a key check; the parts' files and sizes; nothing readable.
  const users = JSON.parse(read('users.enc.json'));
  assert.deepEqual(Object.keys(users).filter((k) => !['totp', 'retired', 'publish', 'apk', 'ask'].includes(k)).sort(), ['check', 'parts', 'recipients', 'v']);
  if (users.apk) assert.ok(/^[A-Za-z0-9_-]{43}$/.test(users.apk.x) && /^[A-Za-z0-9_-]{43}$/.test(users.apk.y) && Object.keys(users.apk).length === 2, 'the approvers\' public key (request v2): public by design');
  if (users.ask) assert.deepEqual([b64ToBytes(users.ask.iv).length, Object.keys(users.ask).sort().join()], [12, 'iv,wrapped'], 'the approvers\' signing key: sealed');
  if (users.totp) assert.deepEqual([b64ToBytes(users.totp.iv).length, Object.keys(users.totp).sort().join()], [12, 'iv,wrapped'], 'the authenticator secret: sealed');
  if (users.publish) assert.deepEqual([b64ToBytes(users.publish.iv).length, Object.keys(users.publish).sort().join()], [12, 'data,iv,v'], 'the shared GitHub token (1.43.0): sealed');
  assert.ok(!/gh[pousr]_|github_pat_/.test(JSON.stringify(users)), 'no GitHub token in plain text');
  if (users.retired) assert.ok(users.retired.every((id) => typeof id === 'string' && b64ToBytes(id).length >= 16), 'retired: passkey ids only');
  assert.equal(users.v, 4, 'format v4: the ways in apart from the parts');
  assert.ok(users.recipients.length >= 1 && users.recipients.some((r) => r.type === 'passphrase' || r.type === 'recovery'), 'a typed way in always remains');
  for (const r of users.recipients) {
    if (r.type === 'passkey' || r.type === 'tag') {
      assert.ok(typeof r.id === 'string' && typeof r.name === 'string');
      if (r.pin) assert.deepEqual([r.pin.name, r.pin.m, r.pin.t, r.pin.p, b64ToBytes(r.pin.salt).length], ['Argon2id', 65536, 3, 1, 16]);
    } else {
      assert.deepEqual([r.kdf.name, r.kdf.m, r.kdf.t, r.kdf.p, b64ToBytes(r.kdf.salt).length], ['Argon2id', 65536, 3, 1, 16]);
    }
    assert.equal(b64ToBytes(r.iv).length, 12);
    assert.equal(b64ToBytes(r.wrapped).length, 32 + 16, 'a wrapped 32-byte key and its tag');
  }
  assert.equal(b64ToBytes(users.check.iv).length, 12);
  assert.deepEqual(Object.keys(users.parts).sort(), ['comic', 'notes', 'voice']);
  // Each part: its name, an IV and ciphertext that looks like ciphertext.
  for (const [name, { file, size }] of Object.entries(users.parts)) {
    const text = read(file), o = JSON.parse(text);
    assert.deepEqual(Object.keys(o).sort(), ['data', 'iv', 'part', 'v'], file);
    assert.deepEqual([o.v, o.part, text.length], [4, name, size], file);
    for (const v of [o.iv, o.data]) assert.ok(typeof v === 'string' && v.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(v), 'base64 only');
    assert.equal(b64ToBytes(o.iv).length, 12);
    assert.doesNotMatch(text, /"items"/);
    // decoded, data must look like ciphertext: none of the plaintext's markers (5+ bytes, so never there by chance) ...
    const data = Buffer.from(b64ToBytes(o.data));
    for (const m of ['{"items"', '"caption"', '"type":"image/', 'text/markdown', 'iVBORw0KGgo', '/9j/4', '\x89PNG\r\n', 'JFIF\0', 'Exif\0\0', 'RIFF', 'ftypmp4', 'OpusHead']) {
      assert.ok(!data.includes(Buffer.from(m, 'latin1')), `${file}: no plaintext marker ${JSON.stringify(m)}`);
    }
    // ... and near-random bytes: JSON holding base64 photos stays near 6 bits per byte, ciphertext near 8
    const count = new Array(256).fill(0);
    for (const byte of data) count[byte]++;
    const entropy = -count.reduce((h, c) => (c ? h + (c / data.length) * Math.log2(c / data.length) : h), 0);
    assert.ok(entropy > 7.99, `${file}: entropy ${entropy.toFixed(4)} bits per byte`);
  }
});

test('the repository never tracks plain class notes or photos', () => {
  const git = (...a) => spawnSync('git', a, { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
  assert.equal(git('check-ignore', '-q', 'notes-private/probe.jpg').status, 0, 'git ignores notes-private/');
  const notes = git('ls-files', 'notes').stdout.split('\n').filter(Boolean);
  assert.ok(notes.every((f) => /^notes\/(users|notes|voice|comic)\.enc\.json$/.test(f)), `notes/ holds only the sealed files: ${notes}`);
  // assets/ holds only the 3D person's textures (skin, eyes, brows, lashes, hair, teeth, tongue), named as scripts/avatar.py and
  // scripts/avatar-extra.py write them (each hair id is listed in assets/hair.json)
  const images = git('ls-files').stdout.split('\n').filter((f) => /\.(jpe?g|png|webp|heic|gif)$/i.test(f) && !/^(icons|store)\//.test(f)
    && !/^assets\/(skin-(female|male)|eyes|eyebrows|eyelashes|teeth|tongue|hair-[a-z0-9]{2,24})\.webp$/.test(f));
  assert.deepEqual(images, [], 'no images outside icons/, store/ and the 3D textures');
});

test('notes-vault script: hidden files left out, symlinked photos followed, folders and other files listed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bodice-notes-'));
  const src = join(dir, 'src'), out = join(dir, 'v.json');
  try {
    mkdirSync(src); mkdirSync(join(src, 'sub'));
    writeFileSync(join(dir, 'outside.png'), Buffer.from(BLUE, 'base64'));
    symlinkSync(join(dir, 'outside.png'), join(src, '1 Linked.png'));
    writeFileSync(join(src, '._1 Linked.png'), 'AppleDouble junk');
    writeFileSync(join(src, '.DS_Store'), 'junk');
    writeFileSync(join(src, '2 Photo.heic'), 'not sealed');
    const r = script([src, out], 'pw');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /^Skipped \(only jpg, png, webp and md are sealed\): (2 Photo\.heic, sub \(not a file\)|sub \(not a file\), 2 Photo\.heic)$/m);
    assert.ok(!r.stderr.includes('._') && !r.stderr.includes('DS_Store'), 'hidden files are not even listed');
    const got = await openNotes(readFileSync(out, 'utf8'), 'pw');
    assert.deepEqual(got.map((i) => [i.name, i.caption, i.data]), [['1 Linked.png', 'Linked', BLUE]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** v2 plaintext: [4-byte length][header JSON][bytes]. */
const pack2 = (head, bytes) => { const h = new TextEncoder().encode(JSON.stringify(head)); const p = new Uint8Array(4 + h.length + bytes.length);
  new DataView(p.buffer).setUint32(0, h.length); p.set(h, 4); p.set(bytes, 4 + h.length); return p; };

test('vault v2: version 1 files still open; v2 sizes must match the bytes exactly', async () => {
  const v1 = await sealRaw(JSON.stringify({ items: ITEMS }), 'pw');
  assert.deepEqual(await openNotes(v1, 'pw'), ITEMS, 'v1 still opens');
  const bytes = b64ToBytes(BLUE), it = { name: 'a.png', caption: 'a', type: 'image/png' };
  assert.deepEqual(await openNotes(await sealRaw(pack2({ items: [{ ...it, size: bytes.length }] }, bytes), 'pw', 2), 'pw'), [{ ...it, data: BLUE }]);
  for (const head of [{ items: [{ ...it, size: bytes.length - 1 }] }, { items: [{ ...it, size: bytes.length + 1 }] }, { items: [{ ...it, size: 0 }] }, { items: [{ ...it, size: '9' }] }]) {
    await refused(openNotes(await sealRaw(pack2(head, bytes), 'pw', 2), 'pw'));
  }
});

test('notes-compress script: photos become small WebP, typed notes are copied, plain files stay out of the repository', { skip: spawnSync('python3', ['-c', 'import PIL']).status !== 0 && 'needs python3 with Pillow' }, () => {
  const py = fileURLToPath(new URL('../scripts/notes-compress.py', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'bodice-compress-'));
  try {
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', '01 Page.png'), Buffer.from(BLUE, 'base64'));
    writeFileSync(join(dir, 'src', '00 Typed notes.md'), MD);
    writeFileSync(join(dir, 'src', 'x.txt'), 'no');
    let r = spawnSync('python3', [py, join(dir, 'src'), join(dir, 'out')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(readdirSync(join(dir, 'out')).sort(), ['00 Typed notes.md', '01 Page.webp']);
    assert.equal(readFileSync(join(dir, 'out', '00 Typed notes.md'), 'utf8'), MD);
    assert.equal(readFileSync(join(dir, 'out', '01 Page.webp')).subarray(8, 12).toString(), 'WEBP');
    assert.match(r.stderr, /Skipped: x\.txt/);
    r = spawnSync('python3', [py, join(dir, 'src'), join(dir, 'out')], { encoding: 'utf8' });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Use an empty folder/);
    r = spawnSync('python3', [py, join(dir, 'src'), fileURLToPath(new URL('../notes-x', import.meta.url))], { encoding: 'utf8' });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /outside the repository/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vault v3: one data key, several ways in; opening with the key; the recipients list holds no secrets', async () => {
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', recovery: 'rc', ...FAST });
  assert.deepEqual(await openNotes(text, 'pw'), ITEMS);
  assert.deepEqual(await openNotes(text, 'rc'), ITEMS, 'the recovery code opens it too');
  assert.deepEqual((await openVault(text, { key })).items, ITEMS);
  assert.deepEqual((await openVault(text, { passphrase: 'pw' })).key, key);
  await refused(openVault(text, { key: crypto.getRandomValues(new Uint8Array(32)) }));
  await refused(openVault(text, { key: new Uint8Array(16) }));
  assert.deepEqual(vaultRecipients(text), [{ type: 'passphrase' }, { type: 'recovery' }]);
  assert.deepEqual(vaultRecipients('not json'), []);
  assert.deepEqual(vaultRecipients(await sealRaw(JSON.stringify({ items: ITEMS }), 'pw')), [], 'v1 has no recipients');
  assert.deepEqual(passkeyRecipients(text), []);
  await assert.rejects(sealVault(ITEMS, {}), TypeError);
  await assert.rejects(sealVault(ITEMS, { passphrase: '', ...FAST }), TypeError);
});

test('vault v3: approve and remove devices, turn the passphrase off (recovery code) and back on', async () => {
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  const device = { id: 'aWQx', name: "Ana's iPhone", iv: 'AAAAAAAAAAAAAAAA', wrapped: 'BBBB' };
  let t = await changeVault(text, key, { addPasskey: device });
  assert.deepEqual(vaultRecipients(t), [{ type: 'passphrase' }, { type: 'passkey', name: "Ana's iPhone", id: 'aWQx' }]);
  assert.deepEqual(passkeyRecipients(t), [{ type: 'passkey', ...device }]);
  t = await changeVault(t, key, { addPasskey: { ...device, name: 'renamed' } }); // the same passkey again replaces it
  assert.deepEqual(vaultRecipients(t).map((r) => r.name ?? r.type), ['passphrase', 'renamed']);
  t = await changeVault(t, key, { addPasskey: { ...device, id: 'aWQy', name: 'iPad' } });
  t = await changeVault(t, key, { remove: 'aWQx' });
  assert.deepEqual(vaultRecipients(t).map((r) => r.name ?? r.type), ['passphrase', 'iPad']);
  assert.equal(JSON.parse(t).data, JSON.parse(text).data, 'the files are not encrypted again');
  t = await changeVault(t, key, { strict: 'recovery-code' }, FAST);
  assert.deepEqual(vaultRecipients(t).map((r) => r.name ?? r.type), ['iPad', 'recovery']);
  await refused(openNotes(t, 'pw'));
  assert.deepEqual(await openNotes(t, 'recovery-code'), ITEMS);
  t = await changeVault(t, key, { passphrase: 'new-pw' }, FAST);
  assert.deepEqual(vaultRecipients(t).map((r) => r.name ?? r.type), ['iPad', 'recovery', 'passphrase']);
  assert.deepEqual(await openNotes(t, 'new-pw'), ITEMS);
  await assert.rejects(changeVault(t, crypto.getRandomValues(new Uint8Array(32)), { remove: 'aWQy' }), { message: NOTES_ERROR });
  await assert.rejects(changeVault(t, key, {}), TypeError);
  await assert.rejects(changeVault(await sealRaw(JSON.stringify({ items: ITEMS }), 'pw'), key, { remove: 'x' }), /version 3/);
});

test('vault: recovery codes are 6 groups of 5 random lowercase letters', async () => {
  const { newRecoveryCode } = await import('../js/vault.js');
  const codes = Array.from({ length: 50 }, newRecoveryCode);
  for (const c of codes) assert.match(c, /^([a-z]{5} ){5}[a-z]{5}$/);
  assert.equal(new Set(codes).size, 50);
});

test('notes-vault script --recipients: lists the ways in, never a secret', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bodice-rec-'));
  try {
    const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
    const f = join(dir, 'v.json');
    writeFileSync(f, await changeVault(text, key, { addPasskey: { id: 'aWQx', name: 'iPad', iv: 'AAAAAAAAAAAAAAAA', wrapped: 'BBBB' } }));
    let r = spawnSync(process.execPath, [SCRIPT, '--recipients', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, 'passphrase\ndevice: iPad\n');
    writeFileSync(f, await sealRaw(JSON.stringify({ items: ITEMS }), 'pw'));
    r = spawnSync(process.execPath, [SCRIPT, '--recipients', f], { encoding: 'utf8' });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Not a version 3 vault/);
    r = spawnSync(process.execPath, [SCRIPT, '--recipients', join(dir, 'none.json')], { encoding: 'utf8' });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /Cannot read the vault/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vault v3: the in-app authenticator secret is sealed under the data key; set, read, drop', async () => {
  const { vaultHasTotp, vaultTotp } = await import('../js/vault.js');
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  assert.equal(vaultHasTotp(text), false);
  assert.equal(await vaultTotp(text, key), null);
  const t = await changeVault(text, key, { totp: 'JBSWY3DPEHPK3PXP' });
  assert.equal(vaultHasTotp(t), true);
  assert.ok(!t.includes('JBSWY3DPEHPK3PXP'), 'the secret is encrypted');
  assert.equal(await vaultTotp(t, key), 'JBSWY3DPEHPK3PXP');
  assert.equal((await openVault(t, { passphrase: 'pw' })).items.length, ITEMS.length, 'the notes still open the same way');
  const off = await changeVault(t, key, { totp: null });
  assert.equal(vaultHasTotp(off), false);
  assert.equal(vaultHasTotp('not json'), false);
  const bad = JSON.stringify({ ...JSON.parse(t), totp: { iv: 1 } });
  await assert.rejects(openVault(bad, { passphrase: 'pw' }), new RegExp(NOTES_ERROR));
});

test('vault v3: a passkey entry may name its code server (https only); the list shows it', async () => {
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  const device = { id: 'aWQx', name: 'Ana', iv: 'AAAA', wrapped: 'AAAA', server: { url: 'https://w.example', id: 'e1' } };
  const t = await changeVault(text, key, { addPasskey: device });
  assert.deepEqual(vaultRecipients(t).at(-1), { type: 'passkey', name: 'Ana', id: 'aWQx', server: true });
  for (const server of [{ url: 'http://w.example', id: 'e1' }, { url: 'https://w.example' }, null]) {
    const o = JSON.parse(t); o.recipients.at(-1).server = server;
    await assert.rejects(openVault(JSON.stringify(o), { passphrase: 'pw' }), new RegExp(NOTES_ERROR), JSON.stringify(server));
  }
});

test('vault v3: the code per way in: all on when it is turned on, then each switched; strict and new passphrases keep it', async () => {
  const { needsCode } = await import('../js/vault.js');
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  assert.equal((await openVault(text, { passphrase: 'pw' })).via, 'passphrase');
  assert.equal((await openVault(text, { key: (await openVault(text, { passphrase: 'pw' })).key })).via, null);
  let t = await changeVault(text, key, { addPasskey: { id: 'aWQx', name: 'Ana', iv: 'AAAA', wrapped: 'AAAA' } });
  assert.equal(needsCode(t, 'passphrase'), false, 'no code secret: never');
  t = await changeVault(t, key, { totp: 'JBSWY3DPEHPK3PXP' });
  assert.equal(needsCode(t, 'passphrase'), true);
  assert.equal(needsCode(t, 'aWQx'), true);
  assert.deepEqual(vaultRecipients(t).map((r) => r.code), [true, true]);
  t = await changeVault(t, key, { setCode: { ref: 'aWQx', on: false } });
  assert.equal(needsCode(t, 'aWQx'), false, 'Face ID alone');
  assert.equal(needsCode(t, 'passphrase'), true, 'the passphrase still needs it');
  assert.equal(needsCode(t, 'unknown'), false);
  await assert.rejects(changeVault(t, key, { setCode: { ref: 'nope', on: true } }), /no such way in/);
  const strict = await changeVault(t, key, { strict: 'recovery-code' }, FAST);
  assert.equal(needsCode(strict, 'recovery'), true, 'the recovery code keeps the passphrase\'s setting');
  assert.equal((await openVault(strict, { passphrase: 'recovery-code' })).via, 'recovery');
  const back = await changeVault(strict, key, { passphrase: 'pw2' }, FAST);
  assert.equal(needsCode(back, 'passphrase'), true);
  const old = JSON.parse(t); old.recipients = old.recipients.map(({ code, ...r }) => r); // eslint-disable-line no-unused-vars
  assert.equal(needsCode(JSON.stringify(old), 'aWQx'), true, '1.13/1.14 files: every way in needs the code');
  const oldText = JSON.stringify(old);
  const oneFlag = await changeVault(oldText, key, { addPasskey: { id: 'aWQy', name: 'New', iv: 'AAAA', wrapped: 'AAAA', code: false } });
  assert.equal(needsCode(oneFlag, 'aWQy'), false, 'the new way in opens alone');
  assert.equal(needsCode(oneFlag, 'passphrase'), true, 'one new flag does not switch the others off');
  assert.equal(needsCode(oneFlag, 'aWQx'), true);
  const off = await changeVault(t, key, { totp: null });
  assert.equal(needsCode(off, 'passphrase'), false);
  assert.ok(vaultRecipients(off).every((r) => !r.code), 'turning the code off drops the flags');
  assert.equal(needsCode('not json', 'x'), false);
  const bad = JSON.parse(t); bad.recipients[0].code = 'yes';
  await assert.rejects(openVault(JSON.stringify(bad), { passphrase: 'pw' }), new RegExp(NOTES_ERROR));
  const noStrictFlag = await changeVault(await changeVault(text, key, { totp: null }), key, { strict: 'rc' }, FAST);
  assert.equal(vaultRecipients(noStrictFlag).find((r) => r.type === 'recovery').code, undefined);
});

test('vault v3: a PIN entry can carry an alt wrap (PIN optional), set and dropped; checked shapes', async () => {
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  const pin = { name: 'Argon2id', m: 64, t: 1, p: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==' };
  let t = await changeVault(text, key, { addPasskey: { id: 'aWQx', name: 'Ana', iv: 'AAAA', wrapped: 'AAAA', pin } });
  t = await changeVault(t, key, { setAlt: { id: 'aWQx', alt: { iv: 'BBBB', wrapped: 'BBBB' } } });
  assert.equal(vaultRecipients(t).at(-1).pinOptional, true);
  assert.deepEqual(JSON.parse(t).recipients.at(-1).alt, { iv: 'BBBB', wrapped: 'BBBB' });
  t = await changeVault(t, key, { dropAlt: 'aWQx' });
  assert.equal(vaultRecipients(t).at(-1).pinOptional, undefined);
  assert.equal(JSON.parse(t).recipients.at(-1).alt, undefined);
  await assert.rejects(changeVault(t, key, { dropAlt: 'nope' }), /no such entry with a PIN/);
  await assert.rejects(changeVault(t, key, { setAlt: { id: 'aWQx', alt: { iv: 1 } } }), /no such entry with a PIN/, 'a damaged alt is never written');
  const bad = JSON.parse(t); bad.recipients.at(-1).alt = { iv: 1 };
  await assert.rejects(openVault(JSON.stringify(bad), { passphrase: 'pw' }), new RegExp(NOTES_ERROR));
});

test('vault v3: registered entries keep owner, date and epk; their shapes are checked', async () => {
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  const t = await changeVault(text, key, { addPasskey: { id: 'aWQx', name: 'Bea', owner: 'Bea', registered: '2026-12-15', epk: { x: 'a', y: 'b' }, iv: 'AAAA', wrapped: 'AAAA' } });
  assert.deepEqual(vaultRecipients(t).at(-1), { type: 'passkey', name: 'Bea', id: 'aWQx', owner: 'Bea', registered: '2026-12-15', epk: true });
  for (const bad of [{ owner: 1 }, { registered: 5 }, { epk: { x: 1 } }]) {
    const o = JSON.parse(t); Object.assign(o.recipients.at(-1), bad);
    await assert.rejects(openVault(JSON.stringify(o), { passphrase: 'pw' }), new RegExp(NOTES_ERROR), JSON.stringify(bad));
  }
});

test('vault v3: edit renames and sets or clears the owner; rewrap replaces the wrap and the PIN fields', async () => {
  const { text, key } = await sealVault(ITEMS, { passphrase: 'pw', ...FAST });
  const pin = { name: 'Argon2id', m: 64, t: 1, p: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==' };
  let t = await changeVault(text, key, { addPasskey: { id: 'aWQx', name: 'Ana', owner: 'Ana', iv: 'AAAA', wrapped: 'AAAA', pin, alt: { iv: 'BBBB', wrapped: 'BBBB' } } });
  t = await changeVault(t, key, { edit: { id: 'aWQx', name: '  Ana   iPhone ', owner: ' Bea ' } });
  assert.deepEqual([vaultRecipients(t).at(-1).name, vaultRecipients(t).at(-1).owner], ['Ana iPhone', 'Bea']);
  t = await changeVault(t, key, { edit: { id: 'aWQx', name: '   ', owner: '' } });
  assert.equal(vaultRecipients(t).at(-1).name, 'Ana iPhone', 'an empty name keeps the old one');
  assert.equal(vaultRecipients(t).at(-1).owner, undefined, 'an empty owner clears it');
  assert.equal(JSON.parse(await changeVault(t, key, { edit: { id: 'aWQx' } })).recipients.at(-1).name, 'Ana iPhone', 'nothing given: unchanged');
  await assert.rejects(changeVault(t, key, { edit: { id: 'nope', name: 'x' } }), /no such way in/);
  const r = await changeVault(t, key, { rewrap: { id: 'aWQx', iv: 'CCCC', wrapped: 'CCCC' } });
  const e = JSON.parse(r).recipients.at(-1);
  assert.deepEqual([e.iv, e.wrapped, e.pin, e.alt], ['CCCC', 'CCCC', undefined, undefined], 'PIN removed');
  const r2 = JSON.parse(await changeVault(r, key, { rewrap: { id: 'aWQx', iv: 'DDDD', wrapped: 'DDDD', pin, alt: { iv: 'EEEE', wrapped: 'EEEE' } } })).recipients.at(-1);
  assert.deepEqual([r2.pin.name, r2.alt.iv], ['Argon2id', 'EEEE']);
  await assert.rejects(changeVault(t, key, { rewrap: { id: 'aWQx', iv: 1, wrapped: 'x' } }), /no such way in/);
  await assert.rejects(changeVault(t, key, { rewrap: { id: 'passphrase', iv: 'AAAA', wrapped: 'AAAA' } }), /no such way in/, 'only devices, keys and tags');
});
