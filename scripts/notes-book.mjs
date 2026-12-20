#!/usr/bin/env node
// The ebook's voiceover: reads every page of the typed notes with Piper (offline neural voice), encodes it as AAC (.m4a) and
// seals it in the notes file under the same data key, so every way in (passphrase, devices, tags) keeps working.
// NOTES_PASSPHRASE=… PIPER=/path/piper PIPER_VOICE=/path/en_US-ryan-high.onnx node scripts/notes-book.mjs [vault=notes/notes.enc.json]
// The passphrase is read from the environment only; the audio exists in plain form only in a temporary folder, removed after.
import { readFileSync, writeFileSync, renameSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openVault, changeVault, b64ToBytes, bytesToB64 } from '../js/vault.js';
import { bookChapters, bookPages, speakable, voiceName, VOICE_TYPE } from '../js/ebook.js';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';

const { NOTES_PASSPHRASE: pass, PIPER, PIPER_VOICE } = process.env;
const file = process.argv[2] ?? 'notes/notes.enc.json';
if (!pass || !PIPER || !PIPER_VOICE) {
  console.error('Usage: NOTES_PASSPHRASE=… PIPER=… PIPER_VOICE=… node scripts/notes-book.mjs [vault]');
  process.exit(2);
}
const text = readFileSync(file, 'utf8');
const { items, key } = await openVault(text, { passphrase: pass });
const md = items.filter((it) => it.type === 'text/markdown').map((it) => new TextDecoder().decode(b64ToBytes(it.data))).join('\n\n');
const titles = (c) => Object.fromEntries(c.steps.map((s) => [s.n, s.title]));
const pages = bookPages(bookChapters(md, { bodice: titles(compute({ ...DEFAULTS }, {})), skirt: titles(computeSkirt({ ...DEFAULTS }, {})) }));
const dir = mkdtempSync(join(tmpdir(), 'book-'));
const voice = [];
try {
  for (const [i, p] of pages.entries()) {
    const words = `${speakable(p.title)} ${speakable(p.md)}`;
    const wav = join(dir, 'p.wav'), m4a = join(dir, 'p.m4a');
    execFileSync(PIPER, ['-m', PIPER_VOICE, '-f', wav, '--length-scale', '1.0', '--sentence-silence', '0.35'], { input: words, stdio: ['pipe', 'ignore', 'ignore'] });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '22050', '-codec:a', 'aac', '-b:a', '32k', '-movflags', '+faststart', m4a]); // AAC-LC
    voice.push({ name: voiceName(p.id), caption: p.title, type: VOICE_TYPE, data: bytesToB64(readFileSync(m4a)) });
    process.stderr.write(`\r${i + 1}/${pages.length} pages`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
process.stderr.write('\n');
const kept = items.filter((it) => !it.type.startsWith('audio/') || it.name.startsWith('voice/comic/')); // an earlier voiceover (MP3 or AAC) is replaced; the comic's voices are kept
const out = await changeVault(text, key, { items: [...kept, ...voice] });
writeFileSync(`${file}.tmp`, out);
renameSync(`${file}.tmp`, file);
console.log(`Sealed ${voice.length} voice pages (${(out.length / 1048576).toFixed(1)} MB file) into ${file}.`);
