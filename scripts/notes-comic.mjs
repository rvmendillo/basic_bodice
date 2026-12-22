#!/usr/bin/env node
// The ebook's comic (1.37.0): each page's dialogue in the storyline (js/comic.js storyDialogue): the chapter's opening
// and closing scenes from the story file, the page itself by rule from the notes text, so the numbers stay the notes'
// own. Every bubble is spoken with Piper in its character's voice (Tala: ljspeech, Mika: ryan), encoded as Opus 16 kbps
// mono in MP4, and sealed with the `comic/<id>.json` dialogue ({ scene, lines }) and the `voice/comic/<id>-<n>.m4a`
// clips in notes/comic.enc.json. A line already voiced (same speaker, same words) keeps its clip, so only new lines are
// spoken. The story file is sealed with them (`comic/story.json`): without STORY=…, the sealed one is used again.
// NOTES_PASSPHRASE=… PIPER=/path/piper TALA_VOICE=/path/en_US-ljspeech-high.onnx STUDENT_VOICE=/path/en_US-ryan-high.onnx \
//   [STORY=/path/story.json] node scripts/notes-comic.mjs [dir=notes]
// The passphrase is read from the environment only; plain audio exists only in a temporary folder, removed after.
// Publish the sealed file with app 1.37.0: earlier versions show the comic without its voices.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeVoice } from './voice-encode.mjs';
import { b64ToBytes, bytesToB64 } from '../js/vault.js';
import { openNotesDir, saveParts } from './notes-files.mjs';
import { bookChapters, bookPages, comicName, comicVoiceName, COMIC_TYPE, VOICE_TYPE } from '../js/ebook.js';
import { storyDialogue, readComic } from '../js/comic.js';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';

const { NOTES_PASSPHRASE: pass, PIPER, TALA_VOICE, STUDENT_VOICE, STORY } = process.env;
const notesDir = process.argv[2] ?? 'notes';
if (!pass || !PIPER || !TALA_VOICE || !STUDENT_VOICE) {
  console.error('Usage: NOTES_PASSPHRASE=… PIPER=… TALA_VOICE=… STUDENT_VOICE=… [STORY=…] node scripts/notes-comic.mjs [dir]');
  process.exit(2);
}
const STORY_ITEM = 'comic/story.json';
const nd = await openNotesDir(notesDir, pass);
const text = (it) => new TextDecoder().decode(b64ToBytes(it.data));
const old = nd.parts.comic ?? [];
const sealedStory = old.find((it) => it.name === STORY_ITEM);
const storyText = STORY ? readFileSync(STORY, 'utf8') : sealedStory && text(sealedStory);
if (!storyText) { console.error('No story: give STORY=/path/story.json (none is sealed yet).'); process.exit(2); }
const story = JSON.parse(storyText);

// The clips already voiced, by speaker and words.
const voiced = new Map();
const clipOf = new Map(old.filter((x) => x.name.startsWith('voice/comic/')).map((x) => [x.name, x.data]));
for (const it of old.filter((x) => x.name.startsWith('comic/') && x.name !== STORY_ITEM)) {
  const id = it.name.slice('comic/'.length, -'.json'.length);
  for (const [n, b] of (readComic(text(it))?.lines ?? []).entries()) {
    const clip = clipOf.get(comicVoiceName(id, n));
    if (clip && b?.who && b?.text) voiced.set(`${b.who}\u0000${b.text}`, clip);
  }
}

const md = nd.parts.notes.filter((it) => it.type === 'text/markdown').map(text).join('\n\n');
const titles = (c) => Object.fromEntries(c.steps.map((s) => [s.n, s.title]));
const chapters = bookChapters(md, { bodice: titles(compute({ ...DEFAULTS }, {})), skirt: titles(computeSkirt({ ...DEFAULTS }, {})) });
const pages = bookPages(chapters);
const missing = chapters.map((c) => c.title).filter((t) => !story.chapters?.[t]);
if (missing.length) console.error(`No story beats for: ${missing.join(', ')} (those chapters have the notes only).`);
const VOICE = { tala: TALA_VOICE, student: STUDENT_VOICE };
const dir = mkdtempSync(join(tmpdir(), 'comic-'));
const fresh = [{ name: STORY_ITEM, caption: story.title ?? 'Story', type: COMIC_TYPE, data: bytesToB64(new TextEncoder().encode(JSON.stringify(story))) }];
let spoken = 0, kept = 0;
try {
  for (const [i, p] of pages.entries()) {
    const inChapter = pages.filter((q) => q.chapter === p.chapter);
    const dialogue = storyDialogue(p, story.chapters?.[chapters[p.chapter].title], { first: inChapter[0] === p, last: inChapter.at(-1) === p });
    fresh.push({ name: comicName(p.id), caption: p.title, type: COMIC_TYPE, data: bytesToB64(new TextEncoder().encode(JSON.stringify(dialogue))) });
    for (const [n, b] of dialogue.lines.entries()) {
      const key = `${b.who}\u0000${b.text}`;
      if (voiced.has(key)) kept++;
      else {
        const wav = join(dir, 'b.wav'), m4a = join(dir, 'b.m4a');
        execFileSync(PIPER, ['-m', VOICE[b.who], '-f', wav, '--length-scale', '1.0'], { input: b.text, stdio: ['pipe', 'ignore', 'ignore'] });
        encodeVoice(wav, m4a); // Opus 16 kbps mono MP4
        voiced.set(key, bytesToB64(readFileSync(m4a)));
        spoken++;
      }
      fresh.push({ name: comicVoiceName(p.id, n), caption: `${p.title} ${n + 1}`, type: VOICE_TYPE, data: voiced.get(key) });
    }
    process.stderr.write(`\r${i + 1}/${pages.length} pages`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
process.stderr.write('\n');
nd.parts.comic = fresh; // the comic part: story, dialogue and voices, replaced whole
const { sizes } = await saveParts(nd, ['comic']);
console.log(`Sealed the comic of ${pages.length} pages (${spoken} lines spoken, ${kept} kept, ${(sizes['comic.enc.json'] / 1048576).toFixed(1)} MB) into ${notesDir}/comic.enc.json.`);
