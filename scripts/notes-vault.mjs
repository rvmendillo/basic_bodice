// Seal the class-note photos and typed notes into encrypted text that the app opens with the passphrase (js/vault.js).
// The plain files are never committed: keep them in notes-private/ (ignored by git) or outside the repository.
//
// Seal: NOTES_PASSPHRASE=… node scripts/notes-vault.mjs <dir> [out=notes/notes.enc.json]
//   Every jpg, png, webp and md file in <dir>, sorted by name. The caption is the file name without its extension and
//   without a leading sort number ("01 Waist band.jpg" -> "Waist band"). Hidden files are left out; others are listed.
// Open: NOTES_PASSPHRASE=… node scripts/notes-vault.mjs --open <vault> <out-dir>
//   Writes every item back to <out-dir>/<name>, byte for byte, so the vault can be sealed again with a new passphrase
//   without the original files. <out-dir> must be empty, and outside the repository or inside notes-private/.
// Recipients: node scripts/notes-vault.mjs --recipients [vault]   lists the ways in (passphrase, recovery code, approved devices).
// The passphrase is never stored or printed.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sealNotes, openNotes, vaultRecipients, bytesToB64, b64ToBytes } from '../js/vault.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.md': 'text/markdown' };
const USAGE = 'Usage: NOTES_PASSPHRASE=… node scripts/notes-vault.mjs <dir> [out=notes/notes.enc.json]\n'
  + '       NOTES_PASSPHRASE=… node scripts/notes-vault.mjs --open <vault> <out-dir>';
const fail = (msg) => { console.error(msg); process.exit(1); };

async function seal(dir, out) {
  let names = [];
  try {
    names = readdirSync(dir);
  } catch (e) {
    fail(`Cannot read the folder ${dir}: ${e.message}`);
  }
  const files = [], skipped = [];
  for (const name of names) {
    if (name.startsWith('.')) continue; // hidden files, macOS "._" copies
    let file = false;
    try { file = statSync(join(dir, name)).isFile(); } catch { /* a broken link */ } // statSync follows symlinks
    if (!file) skipped.push(`${name} (not a file)`);
    else (TYPES[extname(name).toLowerCase()] ? files : skipped).push(name);
  }
  files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })); // "2" before "10"
  if (skipped.length) console.error(`Skipped (only jpg, png, webp and md are sealed): ${skipped.join(', ')}`);
  if (!files.length) fail(`No jpg, png, webp or md files in ${dir}.`);
  const items = files.map((name) => ({
    name,
    caption: name.slice(0, -extname(name).length).replace(/^\d+\s+(?=\S)/, ''), // the sort number only orders
    type: TYPES[extname(name).toLowerCase()],
    data: bytesToB64(readFileSync(join(dir, name))),
  }));
  const text = await sealNotes(items, passphrase);
  // Check before writing: a file the app cannot open must never replace a good one.
  await openNotes(text, passphrase).catch(() => fail('Self-check failed: the sealed file does not open.'));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(`${out}.tmp`, `${text}\n`); // then rename: a crash mid-write never leaves a cut-off vault
  renameSync(`${out}.tmp`, out);
  const md = items.filter((it) => it.type === 'text/markdown').length;
  console.log(`Sealed ${items.length} files (${items.length - md} photos, ${md} markdown) into ${out} (${Math.round(text.length / 1024)} KB).`);
}

/** Plain files may only be written outside the repository, or into notes-private/, which git ignores. */
function plainFilesAllowedIn(dir) {
  const rel = relative(ROOT, resolve(dir));
  const outside = isAbsolute(rel) || rel.split(sep)[0] === '..';
  return outside || rel.split(sep)[0] === 'notes-private';
}

async function open(vault, outDir) {
  if (!plainFilesAllowedIn(outDir)) fail(`Write the plain files outside the repository or into notes-private/ (git ignores it), not ${outDir}.`);
  let there = [];
  try { there = readdirSync(outDir); } catch { /* not made yet */ }
  if (there.length) fail(`Use an empty folder: ${outDir} already has files, which would mix into a new vault.`);
  let text = '';
  try {
    text = readFileSync(vault, 'utf8');
  } catch (e) {
    fail(`Cannot read the vault ${vault}: ${e.message}`);
  }
  const items = await openNotes(text, passphrase).catch((e) => fail(e.message));
  const names = items.map((it) => basename(it.name));
  if (names.some((n) => /^\.{0,2}$/.test(n))) fail('The vault holds an item without a usable file name.');
  mkdirSync(outDir, { recursive: true });
  items.forEach((it, i) => writeFileSync(join(outDir, names[i]), b64ToBytes(it.data)));
  console.log(`Wrote ${items.length} files to ${outDir}.`);
}

const args = process.argv.slice(2);
if (args[0] === '--recipients') {
  const file = args[1] || join(ROOT, 'notes', 'notes.enc.json');
  let text = '';
  try { text = readFileSync(file, 'utf8'); } catch (e) { fail(`Cannot read the vault ${file}: ${e.message}`); }
  const list = vaultRecipients(text);
  if (!list.length) fail('Not a version 3 vault: it has a passphrase only.');
  for (const r of list) console.log(r.type === 'passkey' ? `${r.kind === 'key' ? 'security key' : 'device'}: ${r.name}${r.pin ? ' (PIN)' : ''}` : r.type === 'tag' ? `NFC tag: ${r.name}${r.pin ? ' (PIN)' : ''}` : r.type);
  process.exit(0);
}
const opening = args[0] === '--open';
if (opening ? args.length < 3 : !args.length) fail(USAGE);
const passphrase = process.env.NOTES_PASSPHRASE;
if (!passphrase) fail('Set NOTES_PASSPHRASE to the class passphrase. It is only used here, and is never stored or printed.');
if (opening) await open(args[1], args[2]);
else await seal(args[0], args[1] || join(ROOT, 'notes', 'notes.enc.json'));
