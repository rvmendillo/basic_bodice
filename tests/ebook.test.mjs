import test from 'node:test';
import assert from 'node:assert/strict';
import { bookChapters, bookPages, speakable, voiceName, VOICE_TYPE, VOICE_CODEC, VOICE_UNSUPPORTED, voiceUnsupported } from '../js/ebook.js';
import { VOICE_ARGS } from '../scripts/voice-encode.mjs';
import { sealVault, openVault, changeVault, NOTE_TYPES } from '../js/vault.js';

// Made-up notes only (never the real class notes).
const MD = `# Demo notes

A short introduction.

## 1. Basic Bodice Block

Two sheets.

### Measurements

| Bust | 35 4/8 |
|---|---|
| Waist | 28 |

**1. Square** (app step 1): Draw a square 8 4/8 by 19 2/8.
- a. Mark NCB 4/8 in from CB.
- b. Connect, by curve.

**2.** (app step 2): Mark ½ of 7 = 3 ½.

## 2. Basic Skirt Block

**1.** (app step 1) Square: 22 × 19 2/8.

### Empty

## 3. Darts from the book

Hip − Waist = Difference; 36 − 26 = 10. See \`js/calc.js\` (DEFAULTS in js/calc.js) and "Hip to Waist Ratio", a 2" gap, 14 1/16 and 3/16.
`;

test('chapters and pages: headings, steps, garments, titles from the app', () => {
  const ch = bookChapters(MD, { bodice: { 2: 'New Center Back' } });
  assert.deepEqual(ch.map((c) => [c.title, c.garment]), [['Introduction', null], ['Basic Bodice Block', 'bodice'], ['Basic Skirt Block', 'skirt'], ['Darts from the book', null]]);
  const bodice = ch[1].pages;
  assert.deepEqual(bodice.map((p) => [p.title, p.step, p.garment]), [
    ['Basic Bodice Block', null, null], ['Measurements', null, null], ['Step 1: Square', '1', 'bodice'], ['Step 2: New Center Back', '2', 'bodice']]);
  assert.ok(bodice[2].md.includes('- b. Connect'), 'list lines stay on their step page');
  assert.equal(ch[2].pages[0].title, 'Step 1', 'no title of its own and none given: the step number');
  assert.ok(!ch[2].pages.some((p) => p.title === 'Empty'), 'a heading with nothing under it is dropped');
  const pages = bookPages(ch);
  assert.equal(pages.length, 7);
  assert.equal(new Set(pages.map((p) => p.id)).size, pages.length);
  assert.deepEqual([pages[0].chapter, pages.at(-1).chapter], [0, 3]);
  assert.equal(voiceName(pages[3].id), `voice/${pages[3].id}.m4a`);
  assert.equal(bookChapters('').length, 0);
  assert.deepEqual(bookChapters('## A\n### B\n### B\nx').map((c) => c.pages.map((p) => p.id)), [['1-b']]);
  assert.deepEqual(bookChapters('## A\ntext\n## A2\n### !!\ny')[1].pages.map((p) => p.id), ['2-page'], 'a title with no letters');
  assert.deepEqual(bookChapters('## A\n### Same\nx\n### Same\ny')[0].pages.map((p) => p.id), ['1-same', '1-same-2'], 'ids made unique');
});

test('speakable: markup gone, fractions, labels and signs read out', () => {
  const pages = bookPages(bookChapters(MD));
  assert.equal(speakable(pages[2].md), 'Bust, 35 and four eighths. Waist, 28.');
  assert.equal(speakable(pages[3].md), '1. Square: Draw a square 8 and four eighths by 19 and two eighths. a, Mark N C B four eighths in from C B. b, Connect, by curve.');
  assert.equal(speakable(pages[4].md), '2.: Mark one half of 7 equals 3 and one half.');
  const darts = speakable(pages.at(-1).md);
  assert.ok(darts.startsWith('Hip minus Waist equals Difference; 36 minus 26 equals 10.'), darts);
  assert.ok(darts.includes('See and Hip to Waist Ratio, a 2 inches gap, 14 and 1 sixteenths and 3 sixteenths.'), darts);
  assert.equal(speakable('> A quote,'), 'A quote.');
  assert.equal(speakable('22 × 3 – 1 ¼ & ¾'), '22 times 3, 1 and one quarter and three quarters.');
});

test('vault: the voiceover is sealed under the same key; every way in still opens it', async () => {
  assert.ok(NOTE_TYPES.includes(VOICE_TYPE));
  const md = { name: 'n.md', caption: 'Notes', type: 'text/markdown', data: Buffer.from('# x').toString('base64') };
  const { text, key } = await sealVault([md], { passphrase: 'demo-pass', iterations: 1000 });
  const voice = { name: 'voice/1-x.m4a', caption: 'x', type: VOICE_TYPE, data: Buffer.from([0xff, 0xfb, 0x90, 0x00]).toString('base64') };
  const out = await changeVault(text, key, { items: [md, voice] });
  const a = JSON.parse(text), b = JSON.parse(out);
  assert.deepEqual(b.recipients, a.recipients);
  assert.notEqual(b.data, a.data);
  const opened = await openVault(out, { passphrase: 'demo-pass' });
  assert.deepEqual(opened.items.map((i) => i.type), ['text/markdown', VOICE_TYPE]);
  assert.deepEqual([...opened.key], [...key]);
  await assert.rejects(changeVault(text, key, { items: [] }), /at least one/);
});

test('voices: Opus 16 kbps mono, speech-tuned, in MP4; a device without Opus in MP4 is told so', () => {
  assert.deepEqual(VOICE_ARGS('a.wav', 'b.m4a'), ['-y', '-loglevel', 'error', '-i', 'a.wav', '-ac', '1', '-codec:a', 'libopus', '-b:a', '16k',
    '-application', 'voip', '-movflags', '+faststart', '-f', 'mp4', 'b.m4a']);
  assert.equal(VOICE_TYPE, 'audio/mp4');
  assert.equal(VOICE_CODEC, 'audio/mp4; codecs="opus"');
  assert.equal(voiceUnsupported('NotAllowedError', undefined), null, 'no sound allowed yet: not a format problem');
  assert.equal(voiceUnsupported('NotSupportedError'), VOICE_UNSUPPORTED);
  assert.equal(voiceUnsupported('', 4), VOICE_UNSUPPORTED, 'MEDIA_ERR_SRC_NOT_SUPPORTED');
  assert.equal(voiceUnsupported('', 3), VOICE_UNSUPPORTED, 'MEDIA_ERR_DECODE');
  assert.equal(voiceUnsupported('AbortError', 1), null);
  assert.equal(VOICE_UNSUPPORTED, "This device can't play the voice (needs iOS 17 or later).");
});
