#!/usr/bin/env node
// Adds a typed-notes markdown file (for example the class pages of the newer styles) to the sealed notes as a new
// text/markdown item, under the same data key; an item of the same file name is replaced, everything else is kept.
// NOTES_PASSPHRASE=… node scripts/notes-add-pages.mjs <file.md> [vault=notes/notes.enc.json]
// The passphrase is read from the environment only and never printed. Run notes-book.mjs and notes-comic.mjs after.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { openVault, changeVault, bytesToB64 } from '../js/vault.js';
import { withPages } from '../js/ebook.js';

const pass = process.env.NOTES_PASSPHRASE;
const [md, file = 'notes/notes.enc.json'] = process.argv.slice(2);
if (!pass || !md || !md.toLowerCase().endsWith('.md')) {
  console.error('Usage: NOTES_PASSPHRASE=… node scripts/notes-add-pages.mjs <file.md> [vault]');
  process.exit(2);
}
const text = readFileSync(file, 'utf8');
const { items, key } = await openVault(text, { passphrase: pass });
const out = await changeVault(text, key, { items: withPages(items, md, bytesToB64(readFileSync(md))) });
writeFileSync(`${file}.tmp`, out);
renameSync(`${file}.tmp`, file);
console.log(`Added ${md} to ${file} (${items.length} items before).`);
