#!/usr/bin/env node
// One-time move of the sealed notes from one file (vault v3) to separate files (v4): notes/users.enc.json (the ways in,
// small: an approval changes only this file) and one file per part (notes, voice, comic), each under its own key derived
// from the same master key, so every way in (passphrase, devices, tags) still opens them.
// NOTES_PASSPHRASE=… node scripts/notes-split.mjs [dir=notes]   (the passphrase from the environment only, never printed)
// Publish only once the app version that reads v4 (1.34.0) is live: earlier versions cannot open the split files.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { openVault, splitVault, USERS_FILE, PART_FILES } from '../js/vault.js';
import { atomic } from './notes-files.mjs';

const pass = process.env.NOTES_PASSPHRASE;
const dir = process.argv[2] ?? 'notes';
if (!pass) { console.error('Usage: NOTES_PASSPHRASE=… node scripts/notes-split.mjs [dir]'); process.exit(2); }
if (existsSync(join(dir, USERS_FILE))) { console.error(`${dir} is already split (${USERS_FILE} exists).`); process.exit(1); }
const text = readFileSync(join(dir, PART_FILES.notes), 'utf8');
const { key } = await openVault(text, { passphrase: pass });
const { users, files } = await splitVault(text, key);
for (const [file, t] of Object.entries(files)) atomic(join(dir, file), t); // notes.enc.json becomes the notes part
atomic(join(dir, USERS_FILE), users);
console.log(`Split into ${USERS_FILE} (${(users.length / 1024).toFixed(1)} KB) and ${Object.entries(files).map(([f, t]) => `${f} (${(t.length / 1048576).toFixed(1)} MB)`).join(', ')}.`);
