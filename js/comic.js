// The notes ebook as a comic: Tala (a pattern-maker) and a student talk each page through in speech bubbles.
// Pure: used by the app and by scripts/notes-comic.mjs, which seals the dialogue and its two voices, so both agree.
import { speakable } from './ebook.js';

export const WHO = Object.freeze(['tala', 'student']);
export const BUBBLE_MAX = 200; // characters per bubble: about two lines on a phone

/** Sentences of spoken text, each at most `max` characters (a longer sentence is cut at a space). */
export function splitSentences(text, max = BUBBLE_MAX) {
  const out = [];
  for (const s of String(text).split(/(?<=[.!?:])\s+/).map((x) => x.trim()).filter(Boolean)) {
    let rest = s;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(' ', max);
      const at = cut > 0 ? cut : max; // one word longer than a bubble is cut where it must be
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    out.push(rest);
  }
  return out;
}

const ask = (title) => `${String(title).replace(/[.:?!]+$/, '').trim()}?`;
const tala = (text) => splitSentences(speakable(text)).map((t) => ({ who: 'tala', text: t }));

/** Without sealed dialogue: the student asks the page title, Tala reads the page sentence by sentence. */
export const fallbackDialogue = (page) => [{ who: 'student', text: ask(page.title) }, ...tala(page.md)];

/**
 * The dialogue the sealing script writes, by rule and with no new wording beyond the questions: the student asks the
 * title and Tala explains the text; for each numbered step ("1. …") the student asks "Step N?" and Tala gives the step.
 */
export function dialogueFromNotes(page) {
  const intro = [], steps = [];
  for (const line of page.md.split('\n')) {
    const m = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (m) steps.push({ n: m[1], text: m[2] });
    else if (steps.length) steps[steps.length - 1].text += `\n${line}`; // a step's own lines
    else intro.push(line);
  }
  return [{ who: 'student', text: ask(page.title) }, ...tala(intro.join('\n')),
    ...steps.flatMap((s) => [{ who: 'student', text: `Step ${s.n}?` }, ...tala(s.text)])];
}

/** Sealed dialogue from its JSON text: a list of { who, text }; anything else gives null. */
export function readComic(json) {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : null;
  } catch { return null; }
}

/**
 * The bubbles of a page: the sealed dialogue (unknown speakers and empty text left out) or the fallback. Each bubble
 * keeps `n`, its place in the sealed list, which names its voice item (`voice/comic/<id>-<n>.m4a`).
 */
export function comicDialogue(page, sealed) {
  const ok = (sealed ?? []).map((b, n) => ({ who: b?.who, text: b?.text, n }))
    .filter((b) => WHO.includes(b.who) && typeof b.text === 'string' && b.text.trim());
  if (ok.length) return { sealed: true, bubbles: ok };
  return { sealed: false, bubbles: fallbackDialogue(page).map((b, n) => ({ ...b, n })) };
}

/** True for the comic's own sealed items: the dialogue (`comic/…`) and its voices (`voice/comic/…`). */
export const isComicItem = (it) => it.name.startsWith('comic/') || it.name.startsWith('voice/comic/');
/** The vault's items with the comic replaced: earlier comic items out, the new ones in, everything else kept. */
export const replaceComic = (items, fresh) => [...items.filter((it) => !isComicItem(it)), ...fresh];
