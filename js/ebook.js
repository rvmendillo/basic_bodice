// The class notes as an ebook: the typed notes (markdown) split into chapters and pages, each page with its spoken
// text (for the voiceover) and, for a drafting step, the app step it animates. Pure: used by the app and by
// scripts/notes-book.mjs, which makes the voiceover, so both name the same pages.

/** The voiceover item of a page: `voice/<page id>.m4a`, sealed in the notes file with the rest. */
export const voiceName = (id) => `voice/${id}.m4a`;
/** A comic bubble's voice: `voice/comic/<page id>-<n>.m4a`, n its place in the page's sealed dialogue. */
export const comicVoiceName = (id, n) => `voice/comic/${id}-${n}.m4a`;
/** A page's sealed comic dialogue: `comic/<page id>.json`, a list of { who: 'tala'|'student', text }. */
export const comicName = (id) => `comic/${id}.json`;
export const COMIC_TYPE = 'application/json';
export const VOICE_TYPE = 'audio/mp4'; // Opus 16 kbps mono (speech-tuned) in MP4: iOS 17 and later, Android, desktop browsers
/** The codec string a device must play for the sealed voices. */
export const VOICE_CODEC = 'audio/mp4; codecs="opus"';
export const VOICE_UNSUPPORTED = "This device can't play the voice (needs iOS 17 or later).";
/**
 * After a failed play: the "can't play" message when the failure says the format is not supported (play() rejected
 * with NotSupportedError, or the element's MediaError is MEDIA_ERR_DECODE 3 or MEDIA_ERR_SRC_NOT_SUPPORTED 4), else null.
 * No canPlayType pre-check: iOS Safari answers "" for Opus in MP4 and still plays it.
 */
export const voiceUnsupported = (name, mediaCode) => (name === 'NotSupportedError' || mediaCode === 3 || mediaCode === 4 ? VOICE_UNSUPPORTED : null);

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'page';
const STEP = /\(app step ([0-9A-Z]+[a-z]?)\)/;
// Which garment a chapter drafts: the skirt and the waist band are drawn by the skirt block.
const garmentOf = (title) => (/skirt|waist band/i.test(title) ? 'skirt' : /bodice/i.test(title) ? 'bodice' : null);
const plain = (t) => t.replace(/\*\*|`|\*/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();

/**
 * Chapters and pages from the typed notes. A chapter starts at each `## ` heading (text before the first one is the
 * introduction). Inside a chapter, a new page starts at a `### ` heading or at a paragraph naming an app step.
 * `titles` names a step whose line has no title of its own: { bodice: { '1': 'Square', … }, skirt: { … } }.
 * @returns {{ title: string, pages: { id, title, md, step: string|null, garment: string|null }[] }[]}
 */
export function bookChapters(md, titles = {}) {
  const chapters = [];
  let ch = null, page = null;
  const newChapter = (title) => { ch = { title, garment: garmentOf(title), pages: [] }; chapters.push(ch); page = null; };
  const newPage = (title, step = null) => {
    page = { id: `${chapters.length}-${slug(title)}`, title, md: '', step, garment: step ? ch.garment : null };
    ch.pages.push(page);
  };
  for (const line of md.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.startsWith('# ')) continue; // the book title
    if (line.startsWith('## ')) { newChapter(plain(line.slice(3).replace(/^\d+\.\s*/, ''))); continue; }
    if (!ch) newChapter('Introduction');
    const step = line.match(STEP);
    if (line.startsWith('### ')) { newPage(plain(line.slice(4))); continue; }
    if (step && !/^\s*[-|]/.test(line) && ch.garment) {
      const head = plain(line.split(STEP)[0]).replace(/^\d+[a-z]?\.\s*/, '').replace(/[:.]$/, '').trim() || titles[ch.garment]?.[step[1]];
      newPage(head ? `Step ${step[1]}: ${head}` : `Step ${step[1]}`, step[1]);
    } else if (!page) newPage(ch.title);
    page.md += `${line}\n`;
  }
  for (const c of chapters) {
    for (const p of c.pages) p.md = p.md.trim();
    c.pages = c.pages.filter((p) => p.md); // a heading with nothing under it
    const seen = new Set();
    for (const p of c.pages) { while (seen.has(p.id)) p.id += '-2'; seen.add(p.id); } // unique ids
  }
  return chapters.filter((c) => c.pages.length);
}

const EIGHTHS = ['', 'one eighth', 'two eighths', 'three eighths', 'four eighths', 'five eighths', 'six eighths', 'seven eighths'];
const FRAC = { '½': 'one half', '¼': 'one quarter', '¾': 'three quarters' };
// Pattern labels are read letter by letter: "N C B", not "ncb".
const LABELS = /\b(NCB|BSS|FSS|BSP|FSP|BNH|FNH|BNW|FNW|CBH|CFH|CB|CF|USL|BSL|FSL|WB)\b/g;

/** The words the voice reads for a page: no markup, fractions and labels spoken out, tables read row by row. */
export function speakable(md) {
  return md.split('\n')
    .filter((l) => !/^\s*\|?\s*-{3,}/.test(l)) // table separators
    .map((l) => l.replace(/^\s*>\s?/, '').replace(/^\s*(?:[-*]|\d+\.)\s+/, '').replace(/^#+\s*/, '')
      .replace(/`[^`]*`/g, '').replace(/\(\s*(?:in|and|or|,|\s)*\)/g, '').replace(/\s*\(app steps? [^)]*\)/gi, '').replace(/\([^)]*\.js[^)]*\)/g, '')
      .replace(/\|/g, ', ').replace(/,\s*(,\s*)+/g, ', ').replace(/^\s*,\s*|\s*,\s*$/g, ''))
    .map(plain)
    .filter(Boolean)
    .map((l) => l.replace(/[;,]$/, '.'))
    .map((l) => (/[.:!?]$/.test(l) ? l : `${l}.`))
    .join(' ')
    .replace(/(\d+)\s+(\d)\/8\b/g, (_, w, e) => `${w} and ${EIGHTHS[e]}`)
    .replace(/\b(\d)\/8\b/g, (_, e) => EIGHTHS[e])
    .replace(/(\d+)\s+(\d+)\/16\b/g, '$1 and $2 sixteenths').replace(/\b(\d+)\/16\b/g, '$1 sixteenths')
    .replace(/(\d+)\s*([½¼¾])/g, (_, w, f) => `${w} and ${FRAC[f]}`)
    .replace(/[½¼¾]/g, (f) => FRAC[f])
    .replace(/\b([a-h])\.\s/g, '$1, ') // list letters "a." read as "a,"
    .replace(LABELS, (m) => m.split('').join(' '))
    .replace(/(\d)\s*["″]/g, '$1 inches').replace(/["“”″]/g, '')
    .replace(/\s=\s/g, ' equals ').replace(/\s\+\s/g, ' plus ').replace(/\s[−-]\s/g, ' minus ')
    .replace(/×/g, ' times ').replace(/–|—/g, ', ').replace(/&/g, ' and ')
    .replace(/\s+/g, ' ').replace(/\s+([.,:;])/g, '$1').replace(/([.:])\./g, '$1').trim();
}

/** Every page in reading order, with its chapter index: for the table of contents and next and previous. */
export const bookPages = (chapters) => chapters.flatMap((c, ci) => c.pages.map((p) => ({ ...p, chapter: ci })));

/**
 * A typed-notes file as a vault item: its name, a caption without the extension and leading sort number (as
 * scripts/notes-vault.mjs makes them), and the markdown as base64. An item of the same name is replaced; others kept.
 */
export function withPages(items, fileName, b64) {
  const name = fileName.split(/[\\/]/).pop();
  const caption = name.replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]*/, '').trim() || name;
  return [...items.filter((it) => it.name !== name), { name, caption, type: 'text/markdown', data: b64 }];
}

/**
 * The newer families' pages, made by the app from its own drafting (never copied from the notes): a chapter per
 * family, a page per style with each step as the app shows it. `styles`: [{ id, family, familyName, name, fromNotes, steps }].
 */
export function styleChapters(styles) {
  const fams = [...new Set(styles.map((s) => s.familyName))];
  return fams.map((f) => ({ title: `${f} (from the app's drafting)`, garment: null, generated: true,
    pages: styles.filter((s) => s.familyName === f).map((s) => ({ id: `app-${s.id}`, title: s.name, step: null, garment: null,
      md: [`### ${s.name}`, s.fromNotes ? '' : '*A variation the app adds; not in the class notes.*', ...s.steps.map((st) => `**${st.n}. ${st.title}.** ${st.text}`)].filter(Boolean).join('\n\n') })) }));
}
