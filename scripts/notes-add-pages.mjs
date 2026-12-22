#!/usr/bin/env node
// Adds a typed-notes markdown file (for example the class pages of the newer styles) to the sealed notes as a new
// text/markdown item, under the same data key; an item of the same file name is replaced, everything else is kept.
// NOTES_PASSPHRASE=… node scripts/notes-add-pages.mjs <file.md> [vault=notes/notes.enc.json]
// The passphrase is read from the environment only and never printed. Run notes-book.mjs and notes-comic.mjs after.
import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { bytesToB64 } from '../js/vault.js';
import { withPages } from '../js/ebook.js';
import { openNotesDir, saveParts } from './notes-files.mjs';

const pass = process.env.NOTES_PASSPHRASE;
const args = process.argv.slice(2), di = args.indexOf('--dir');
const dir = di >= 0 ? args.splice(di, 2)[1] : 'notes';
const PHOTO = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
if (!pass || !args.length || !args.every((f) => f.toLowerCase().endsWith('.md') || PHOTO[extname(f).toLowerCase()])) {
  console.error('Usage: NOTES_PASSPHRASE=… node scripts/notes-add-pages.mjs <file.md | photo.webp/jpg/png …> [--dir notes]');
  process.exit(2);
}
const nd = await openNotesDir(dir, pass);
const before = nd.parts.notes.length;
for (const f of args) {
  const type = PHOTO[extname(f).toLowerCase()];
  if (!type) { nd.parts.notes = withPages(nd.parts.notes, f, bytesToB64(readFileSync(f))); continue; }
  const name = `photos/${basename(f)}`; // a photo again under the same name replaces it
  nd.parts.notes = [...nd.parts.notes.filter((it) => it.name !== name), { name, caption: basename(f, extname(f)), type, data: bytesToB64(readFileSync(f)) }];
}
const { sizes } = await saveParts(nd, ['notes']);
console.log(`Added ${args.length} file(s) to the notes part (${before} items before, ${nd.parts.notes.length} now; ${(sizes['notes.enc.json'] / 1048576).toFixed(1)} MB).`);
