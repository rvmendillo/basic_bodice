#!/usr/bin/env node
// The ebook's comic: writes each page's dialogue by rule from the notes text (js/comic.js, no invented content), speaks
// every bubble with Piper in its character's voice (Tala: ljspeech, the student: ryan), encodes it as Opus 16 kbps mono in MP4
// and seals the `comic/<id>.json` dialogue and the `voice/comic/<id>-<n>.m4a` clips in the notes file under the same
// data key. Earlier comic items are replaced; everything else is kept.
// NOTES_PASSPHRASE=… PIPER=/path/piper TALA_VOICE=/path/en_US-ljspeech-high.onnx STUDENT_VOICE=/path/en_US-ryan-high.onnx \
//   node scripts/notes-comic.mjs [vault=notes/notes.enc.json]
// The passphrase is read from the environment only; plain audio exists only in a temporary folder, removed after.
// Publish the sealed file only once app 1.31.0 is live: earlier versions refuse a vault holding application/json items.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeVoice } from './voice-encode.mjs';
import { b64ToBytes, bytesToB64 } from '../js/vault.js';
import { openNotesDir, saveParts } from './notes-files.mjs';
import { bookChapters, bookPages, comicName, comicVoiceName, COMIC_TYPE, VOICE_TYPE } from '../js/ebook.js';
import { dialogueFromNotes } from '../js/comic.js';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';

const { NOTES_PASSPHRASE: pass, PIPER, TALA_VOICE, STUDENT_VOICE } = process.env;
const notesDir = process.argv[2] ?? 'notes';
if (!pass || !PIPER || !TALA_VOICE || !STUDENT_VOICE) {
  console.error('Usage: NOTES_PASSPHRASE=… PIPER=… TALA_VOICE=… STUDENT_VOICE=… node scripts/notes-comic.mjs [dir]');
  process.exit(2);
}
const nd = await openNotesDir(notesDir, pass);
const md = nd.parts.notes.filter((it) => it.type === 'text/markdown').map((it) => new TextDecoder().decode(b64ToBytes(it.data))).join('\n\n');
const titles = (c) => Object.fromEntries(c.steps.map((s) => [s.n, s.title]));
const pages = bookPages(bookChapters(md, { bodice: titles(compute({ ...DEFAULTS }, {})), skirt: titles(computeSkirt({ ...DEFAULTS }, {})) }));
const VOICE = { tala: TALA_VOICE, student: STUDENT_VOICE };
const dir = mkdtempSync(join(tmpdir(), 'comic-'));
const fresh = [];
let clips = 0;
try {
  for (const [i, p] of pages.entries()) {
    const dialogue = dialogueFromNotes(p);
    fresh.push({ name: comicName(p.id), caption: p.title, type: COMIC_TYPE, data: bytesToB64(new TextEncoder().encode(JSON.stringify(dialogue))) });
    for (const [n, b] of dialogue.entries()) {
      const wav = join(dir, 'b.wav'), m4a = join(dir, 'b.m4a');
      execFileSync(PIPER, ['-m', VOICE[b.who], '-f', wav, '--length-scale', '1.0'], { input: b.text, stdio: ['pipe', 'ignore', 'ignore'] });
      encodeVoice(wav, m4a); // Opus 16 kbps mono MP4
      fresh.push({ name: comicVoiceName(p.id, n), caption: `${p.title} ${n + 1}`, type: VOICE_TYPE, data: bytesToB64(readFileSync(m4a)) });
      clips++;
    }
    process.stderr.write(`\r${i + 1}/${pages.length} pages`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
process.stderr.write('\n');
nd.parts.comic = fresh; // the comic part: dialogue and voices, replaced whole
const { sizes } = await saveParts(nd, ['comic']);
console.log(`Sealed the comic of ${pages.length} pages (${clips} voiced bubbles, ${(sizes['comic.enc.json'] / 1048576).toFixed(1)} MB) into ${notesDir}/comic.enc.json.`);
