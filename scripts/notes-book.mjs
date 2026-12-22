#!/usr/bin/env node
// The ebook's voiceover: reads every page of the typed notes with Piper (offline neural voice), encodes it as Opus 16 kbps mono in MP4 (.m4a) and
// seals it in the notes file under the same data key, so every way in (passphrase, devices, tags) keeps working.
// NOTES_PASSPHRASE=… PIPER=/path/piper PIPER_VOICE=/path/en_US-ryan-high.onnx node scripts/notes-book.mjs [vault=notes/notes.enc.json]
// The passphrase is read from the environment only; the audio exists in plain form only in a temporary folder, removed after.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeVoice } from './voice-encode.mjs';
import { b64ToBytes, bytesToB64 } from '../js/vault.js';
import { openNotesDir, saveParts } from './notes-files.mjs';
import { bookChapters, bookPages, speakable, voiceName, VOICE_TYPE } from '../js/ebook.js';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';

const { NOTES_PASSPHRASE: pass, PIPER, PIPER_VOICE } = process.env;
const notesDir = process.argv[2] ?? 'notes';
if (!pass || !PIPER || !PIPER_VOICE) {
  console.error('Usage: NOTES_PASSPHRASE=… PIPER=… PIPER_VOICE=… node scripts/notes-book.mjs [dir]');
  process.exit(2);
}
const nd = await openNotesDir(notesDir, pass);
const md = nd.parts.notes.filter((it) => it.type === 'text/markdown').map((it) => new TextDecoder().decode(b64ToBytes(it.data))).join('\n\n');
const titles = (c) => Object.fromEntries(c.steps.map((s) => [s.n, s.title]));
const pages = bookPages(bookChapters(md, { bodice: titles(compute({ ...DEFAULTS }, {})), skirt: titles(computeSkirt({ ...DEFAULTS }, {})) }));
const dir = mkdtempSync(join(tmpdir(), 'book-'));
const voice = [];
try {
  for (const [i, p] of pages.entries()) {
    const words = `${speakable(p.title)} ${speakable(p.md)}`;
    const wav = join(dir, 'p.wav'), m4a = join(dir, 'p.m4a');
    execFileSync(PIPER, ['-m', PIPER_VOICE, '-f', wav, '--length-scale', '1.0', '--sentence-silence', '0.35'], { input: words, stdio: ['pipe', 'ignore', 'ignore'] });
    encodeVoice(wav, m4a); // Opus 16 kbps mono MP4
    voice.push({ name: voiceName(p.id), caption: p.title, type: VOICE_TYPE, data: bytesToB64(readFileSync(m4a)) });
    process.stderr.write(`\r${i + 1}/${pages.length} pages`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
process.stderr.write('\n');
nd.parts.voice = voice; // the voice part is the book's voice only (the comic's voices are in the comic part)
const { sizes } = await saveParts(nd, ['voice']);
console.log(`Sealed ${voice.length} voice pages (${(sizes['voice.enc.json'] / 1048576).toFixed(1)} MB) into ${notesDir}/voice.enc.json.`);
