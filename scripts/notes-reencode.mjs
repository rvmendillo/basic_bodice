#!/usr/bin/env node
// Re-encodes every voice already sealed in the notes file (book pages and comic bubbles) to Opus 16 kbps mono MP4
// (scripts/voice-encode.mjs), without running Piper again. Names and captions are kept; the type stays audio/mp4.
// NOTES_PASSPHRASE=… node scripts/notes-reencode.mjs [vault=notes/notes.enc.json]
// The passphrase is read from the environment only and never printed; plain audio exists only in a temporary folder,
// removed after, also on error.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { b64ToBytes, bytesToB64 } from '../js/vault.js';
import { openNotesDir, saveParts } from './notes-files.mjs';
import { VOICE_TYPE } from '../js/ebook.js';
import { encodeVoice } from './voice-encode.mjs';

const pass = process.env.NOTES_PASSPHRASE;
const dir = process.argv[2] ?? 'notes';
if (!pass) {
  console.error('Usage: NOTES_PASSPHRASE=… node scripts/notes-reencode.mjs [dir]');
  process.exit(2);
}
const nd = await openNotesDir(dir, pass);
const tmp = mkdtempSync(join(tmpdir(), 'reencode-'));
const names = ['voice', 'comic'];
const total = names.reduce((n, p) => n + nd.parts[p].filter((it) => it.type.startsWith('audio/')).length, 0);
let done = 0;
try {
  for (const p of names) {
    nd.parts[p] = nd.parts[p].map((it) => {
      if (!it.type.startsWith('audio/')) return it;
      const src = join(tmp, 'in'), dst = join(tmp, 'out.m4a');
      writeFileSync(src, b64ToBytes(it.data));
      encodeVoice(src, dst);
      process.stderr.write(`\r${++done}/${total} voices`);
      return { ...it, type: VOICE_TYPE, data: bytesToB64(readFileSync(dst)) };
    });
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
process.stderr.write('\n');
const { sizes } = await saveParts(nd, names.filter((p) => nd.parts[p].length));
console.log(`Re-encoded ${done} voices; ${Object.entries(sizes).map(([f, n]) => `${f} ${(n / 1048576).toFixed(1)} MB`).join(', ')}.`);
