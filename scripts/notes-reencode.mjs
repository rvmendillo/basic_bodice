#!/usr/bin/env node
// Re-encodes every voice already sealed in the notes file (book pages and comic bubbles) to Opus 16 kbps mono MP4
// (scripts/voice-encode.mjs), without running Piper again. Names and captions are kept; the type stays audio/mp4.
// NOTES_PASSPHRASE=… node scripts/notes-reencode.mjs [vault=notes/notes.enc.json]
// The passphrase is read from the environment only and never printed; plain audio exists only in a temporary folder,
// removed after, also on error.
import { readFileSync, writeFileSync, renameSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openVault, changeVault, b64ToBytes, bytesToB64 } from '../js/vault.js';
import { VOICE_TYPE } from '../js/ebook.js';
import { encodeVoice } from './voice-encode.mjs';

const pass = process.env.NOTES_PASSPHRASE;
const file = process.argv[2] ?? 'notes/notes.enc.json';
if (!pass) {
  console.error('Usage: NOTES_PASSPHRASE=… node scripts/notes-reencode.mjs [vault]');
  process.exit(2);
}
const text = readFileSync(file, 'utf8');
const { items, key } = await openVault(text, { passphrase: pass });
const dir = mkdtempSync(join(tmpdir(), 'reencode-'));
const total = items.filter((it) => it.type.startsWith('audio/')).length;
let done = 0;
const out = [];
try {
  for (const it of items) {
    if (!it.type.startsWith('audio/')) { out.push(it); continue; }
    const src = join(dir, 'in'), dst = join(dir, 'out.m4a');
    writeFileSync(src, b64ToBytes(it.data));
    encodeVoice(src, dst);
    out.push({ ...it, type: VOICE_TYPE, data: bytesToB64(readFileSync(dst)) });
    process.stderr.write(`\r${++done}/${total} voices`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
process.stderr.write('\n');
const sealed = await changeVault(text, key, { items: out });
writeFileSync(`${file}.tmp`, sealed);
renameSync(`${file}.tmp`, file);
console.log(`Re-encoded ${done} voices (${items.length - done} other items kept); ${file} is now ${(sealed.length / 1048576).toFixed(1)} MB.`);
