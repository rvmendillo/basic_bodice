import test from 'node:test';
import assert from 'node:assert/strict';
import { comicDialogue, dialogueFromNotes, fallbackDialogue, readComic, splitSentences, replaceComic, isComicItem, storyDialogue, BUBBLE_MAX, NAMES, SCENES } from '../js/comic.js';
import { character, poseFor, POSES } from '../js/comic-art.js';
import { comicVoiceName, comicName, COMIC_TYPE, withPages } from '../js/ebook.js';
import { NOTE_TYPES } from '../js/vault.js';

// Made-up notes only (never the real class notes).
const PAGE = { id: '1-demo', title: 'Demo page:', md: 'Fold the paper. Mark **2 4/8** down.\n\n1. Draw a line.\n   Keep it straight.\n2. Cut it.' };

test('names and types of the comic items', () => {
  assert.equal(comicVoiceName('1-demo', 3), 'voice/comic/1-demo-3.m4a');
  assert.equal(comicName('1-demo'), 'comic/1-demo.json');
  assert.equal(COMIC_TYPE, 'application/json');
  assert.ok(NOTE_TYPES.includes(COMIC_TYPE));
});

test('splitSentences: one bubble per sentence, long ones cut at a space', () => {
  assert.deepEqual(splitSentences('One. Two? Three: four!  '), ['One.', 'Two?', 'Three:', 'four!']);
  const long = `${'word '.repeat(60).trim()}.`;
  const parts = splitSentences(long);
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= BUBBLE_MAX));
  assert.equal(parts.join(' '), long);
  assert.deepEqual(splitSentences('x'.repeat(25), 10), ['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]); // no space to cut at
  assert.deepEqual(splitSentences(''), []);
});

test('fallback: the student asks the title, Tala reads the page sentence by sentence', () => {
  const d = fallbackDialogue(PAGE);
  assert.deepEqual(d[0], { who: 'student', text: 'Demo page?' });
  assert.deepEqual(d.slice(1, 3), [{ who: 'tala', text: 'Fold the paper.' }, { who: 'tala', text: 'Mark 2 and four eighths down.' }]);
  assert.ok(d.slice(1).every((b) => b.who === 'tala'));
});

test('dialogueFromNotes: title question, explanation, then "Step N?" and the step for each numbered step', () => {
  assert.deepEqual(dialogueFromNotes(PAGE), [
    { who: 'student', text: 'Demo page?' },
    { who: 'tala', text: 'Fold the paper.' }, { who: 'tala', text: 'Mark 2 and four eighths down.' },
    { who: 'student', text: 'Step 1?' }, { who: 'tala', text: 'Draw a line.' }, { who: 'tala', text: 'Keep it straight.' },
    { who: 'student', text: 'Step 2?' }, { who: 'tala', text: 'Cut it.' },
  ]);
  assert.deepEqual(dialogueFromNotes({ title: 'Only', md: 'Text.' }), [{ who: 'student', text: 'Only?' }, { who: 'tala', text: 'Text.' }]);
});

test('comicDialogue: sealed bubbles as sealed, unknown speakers ignored, places kept for the voices', () => {
  const sealed = [{ who: 'student', text: 'Why?' }, { who: 'narrator', text: 'x' }, null, { who: 'tala', text: '  ' }, { who: 'tala', text: 'Because.' }];
  assert.deepEqual(comicDialogue(PAGE, sealed), { sealed: true, bubbles: [{ who: 'student', text: 'Why?', n: 0 }, { who: 'tala', text: 'Because.', n: 4 }], scene: null });
  assert.deepEqual(comicDialogue(PAGE, { scene: 'night', lines: sealed }), { sealed: true, bubbles: [{ who: 'student', text: 'Why?', n: 0 }, { who: 'tala', text: 'Because.', n: 4 }], scene: 'night' });
  for (const s of [null, undefined, [], [{ who: 'x', text: 'y' }], { scene: 'night', lines: [] }, { scene: 'night' }]) {
    const d = comicDialogue(PAGE, s);
    assert.equal(d.sealed, false);
    assert.equal(d.bubbles[0].text, 'Demo page?');
    assert.deepEqual(d.bubbles.map((b) => b.n), d.bubbles.map((_, i) => i));
    assert.equal(d.scene, null);
  }
});

test('readComic: { scene, lines } (1.37.0) or a JSON list (1.31.0), else null', () => {
  assert.deepEqual(readComic('[{"who":"tala","text":"Hi."}]'), { scene: null, lines: [{ who: 'tala', text: 'Hi.' }] });
  assert.deepEqual(readComic('{"scene":"night","lines":[{"who":"tala","text":"Hi."}]}'), { scene: 'night', lines: [{ who: 'tala', text: 'Hi.' }] });
  assert.deepEqual(readComic('{"scene":"moon","lines":[]}'), { scene: null, lines: [] }); // an unknown scene is left out
  for (const bad of ['{"who":"tala"}', 'null', '"x"', '{"lines":"x"}', 'not json']) assert.equal(readComic(bad), null);
});

test('storyDialogue: the chapter opener on its first page, Mika reacts after every third step, the closer on its last page', () => {
  const steps = Array.from({ length: 7 }, (_, i) => `${i + 1}. Step text ${i + 1}.`).join('\n');
  const page = { id: '2-x', title: 'Many steps', md: `Intro.\n\n${steps}` };
  const beats = { scene: 'cutting', opener: [['student', 'Hello!'], ['tala', 'Welcome.']], closer: [['tala', 'Done.']] };
  const plain = dialogueFromNotes(page);
  const mid = storyDialogue(page, beats);
  assert.equal(mid.scene, 'cutting');
  const extra = mid.lines.filter((b) => !plain.some((p) => p.who === b.who && p.text === b.text));
  assert.deepEqual(extra.map((b) => b.who), ['student', 'student']); // after step 3 and step 6, not after the 7th
  assert.ok(mid.lines.findIndex((b) => b.text === 'Step 4?') - mid.lines.findIndex((b) => b === extra[0]) === 1);
  assert.equal(mid.lines.length, plain.length + 2);
  const both = storyDialogue(page, beats, { first: true, last: true });
  assert.deepEqual(both.lines.slice(0, 2), [{ who: 'student', text: 'Hello!' }, { who: 'tala', text: 'Welcome.' }]);
  assert.deepEqual(both.lines.at(-1), { who: 'tala', text: 'Done.' });
  assert.deepEqual(storyDialogue(page, undefined, { first: true, last: true }), { scene: null, lines: mid.lines });
  assert.equal(storyDialogue(page, { scene: 'moon' }).scene, null);
  assert.deepEqual(storyDialogue({ title: 'T', md: 'One. Two.' }, null).lines, dialogueFromNotes({ title: 'T', md: 'One. Two.' }));
  assert.deepEqual(NAMES, { tala: 'Tala', student: 'Mika' });
  assert.ok(SCENES.includes('showcase') && SCENES.length === 5);
});

test('replaceComic: earlier comic items out, the rest kept', () => {
  const items = [{ name: 'a.md' }, { name: 'voice/1-x.m4a' }, { name: 'comic/1-x.json' }, { name: 'voice/comic/1-x-0.m4a' }];
  assert.deepEqual(replaceComic(items, [{ name: 'comic/2.json' }]).map((i) => i.name), ['a.md', 'voice/1-x.m4a', 'comic/2.json']);
  assert.equal(isComicItem({ name: 'voice/1-x.m4a' }), false);
});

test('withPages: a markdown file as a new item; the same file name replaced', () => {
  const items = withPages([{ name: 'a.md' }, { name: '12 Styles.md' }], 'notes-private/12 Styles.md', 'QQ==');
  assert.deepEqual(items, [{ name: 'a.md' }, { name: '12 Styles.md', caption: 'Styles', type: 'text/markdown', data: 'QQ==' }]);
  assert.equal(withPages([], 'C:\\n\\07.md', 'QQ==')[0].caption, '07.md');
});

test('character art: each character in each pose, decorative SVG', () => {
  const seen = new Set();
  for (const who of ['tala', 'student']) for (const pose of POSES) {
    const svg = character(who, pose);
    assert.match(svg, /^<svg [^>]*aria-hidden="true"/);
    assert.ok(svg.includes(`char-${who}`) && svg.endsWith('</svg>'));
    seen.add(svg);
  }
  assert.equal(seen.size, 6);
  assert.ok(character('ghost', 'dance').includes('char-student'));
  assert.equal(poseFor('student', 3), 'ask');
  assert.equal(poseFor('tala', 0), 'explain');
  assert.equal(poseFor('tala', 1), 'point');
});

test('character: inherited property names fall back to the student', () => {
  for (const who of ['constructor', 'toString', '__proto__']) assert.match(character(who, 'ask'), /class="char char-student pose-ask"/);
  for (const pose of ['constructor', 'toString', '__proto__']) assert.match(character('tala', pose), /class="char char-tala pose-explain"[^]*d="M22 40 L12 52 M42 40 L54 30"/);
});
