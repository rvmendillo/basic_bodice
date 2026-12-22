// The notes ebook as a comic: Tala (a pattern-maker) and Mika, her new student, talk each page through in speech
// bubbles, with a storyline across the chapters (1.37.0): Mika's four weeks to the class showcase.
// Pure: used by the app and by scripts/notes-comic.mjs, which seals the dialogue and its two voices, so both agree.
import { speakable } from './ebook.js';

export const WHO = Object.freeze(['tala', 'student']);
/** The names shown in the bubbles ("student" stays the voice's key). */
export const NAMES = Object.freeze({ tala: 'Tala', student: 'Mika' });
/** Where a chapter's scene is set: each has its own backdrop in the app. */
export const SCENES = Object.freeze(['atelier', 'cutting', 'fitting', 'night', 'showcase']);
// Mika's short reactions between steps: no notes content, only the storyline's voice.
const REACTIONS = Object.freeze(['Got it.', 'Oh, that is why.', 'Let me try that.', 'Measure twice, draw once.', 'That makes sense now.', 'Okay, next one.']);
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

/**
 * Sealed dialogue from its JSON text: { scene, lines } (1.37.0) or a list of { who, text } (1.31.0, no scene), as
 * { scene, lines }; anything else gives null. An unknown scene is left out.
 */
export function readComic(json) {
  try {
    const v = JSON.parse(json);
    if (Array.isArray(v)) return { scene: null, lines: v };
    return v && Array.isArray(v.lines) ? { scene: SCENES.includes(v.scene) ? v.scene : null, lines: v.lines } : null;
  } catch { return null; }
}

/**
 * A page's dialogue in the storyline: the chapter's opening scene on its first page, then the page by rule (as
 * dialogueFromNotes, with a short reaction from Mika after every third step), then the chapter's closing scene on its
 * last page. `beats`: { scene, opener: [[who, text]], closer: [[who, text]] } for the chapter, or none.
 */
export function storyDialogue(page, beats, { first = false, last = false } = {}) {
  const say = ([who, text]) => ({ who, text });
  const lines = [];
  let steps = 0;
  for (const b of dialogueFromNotes(page)) {
    if (b.who === 'student' && /^Step \S+\?$/.test(b.text)) {
      if (steps && steps % 3 === 0) lines.push({ who: 'student', text: REACTIONS[(steps / 3 - 1) % REACTIONS.length] }); // after steps 3, 6, 9…
      steps++;
    }
    lines.push(b);
  }
  return { scene: SCENES.includes(beats?.scene) ? beats.scene : null,
    lines: [...(first ? (beats?.opener ?? []).map(say) : []), ...lines, ...(last ? (beats?.closer ?? []).map(say) : [])] };
}

/**
 * The bubbles of a page: the sealed dialogue (unknown speakers and empty text left out) or the fallback. Each bubble
 * keeps `n`, its place in the sealed list, which names its voice item (`voice/comic/<id>-<n>.m4a`).
 */
export function comicDialogue(page, sealed) {
  const lines = Array.isArray(sealed) ? sealed : sealed?.lines ?? [];
  const ok = lines.map((b, n) => ({ who: b?.who, text: b?.text, n }))
    .filter((b) => WHO.includes(b.who) && typeof b.text === 'string' && b.text.trim());
  if (ok.length) return { sealed: true, bubbles: ok, scene: sealed?.scene ?? null };
  return { sealed: false, bubbles: fallbackDialogue(page).map((b, n) => ({ ...b, n })), scene: null };
}

/** True for the comic's own sealed items: the dialogue (`comic/…`) and its voices (`voice/comic/…`). */
export const isComicItem = (it) => it.name.startsWith('comic/') || it.name.startsWith('voice/comic/');
/** The vault's items with the comic replaced: earlier comic items out, the new ones in, everything else kept. */
export const replaceComic = (items, fresh) => [...items.filter((it) => !isComicItem(it)), ...fresh];
