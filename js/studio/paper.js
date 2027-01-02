// The atelier's paper (story 11.0 Appendix A, 11.7): what its documents for a client have in common, the quotation (quote.js) and the
// statement of account (statement.js): the header as in the owner's sample, parts with a name, and pages that turn by themselves.
import { assemble, drawText, drawRect, drawLine, wrapLines, PAGE } from '../pdf.js';
import { printable } from '../draw.js';

export const BUSINESS = 'TDR Atelier';
export const TAGLINE = 'CUSTOM COUTURE • MADE WITH CARE';
export const ROSE = '#a3746d', BLUSH = '#f6eeeb', INK = '#333333', GREY = '#777777';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "January 10, 2027" from "2027-01-10". */
export const longDate = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

/** The letters of `text` that the document cannot show, or '': said before it leaves. */
export const missing = (text) => [...new Set([...text].filter((ch) => !/[₱\n?]/.test(ch) && printable(ch) === '?'))].join(' ');
/**
 * A document named `title`, whose pages after the first say `runs` at their top. Gives what is drawn with: `y` (how high the next
 * line stands), `draw(s)`, `say(x, size, text, how)` at that height, `room(h)` (the next page when `h` points more do not fit),
 * `head(text)`, `figure(label, amount, how)` (an amount at the right), `paragraph(text)`, `thanks()` and `bytes()`.
 */
export function paper(title, runs, size = 'a4') {
  const [W, H] = PAGE[size], m = 50, cx = W / 2, right = W - m, pages = [];
  const p = { m, cx, right, y: H - 70, images: [], content: '',
    draw(s) { p.content += s; }, say(x, pt, text, how) { p.draw(drawText(x, p.y, pt, text, how)); },
    turn() {
      pages.push({ size: [W, H], content: p.content, images: p.images });
      p.images = []; p.content = ''; p.y = H - 60; p.say(m + 6, 7.5, `${BUSINESS.toUpperCase()} • ${runs} • PAGE ${pages.length + 1}`, { color: GREY }); p.y -= 28;
    },
    room(h) { if (p.y - h < 40) p.turn(); },
    head(text, after = 30) { p.room(14 + after); p.say(m + 6, 9, text, { bold: true, color: ROSE }); p.y -= 14; },
    figure(label, amount, { size: pt = 8.5, color = INK, bold } = {}) { p.say(m + 6, pt, label, { color, bold }); p.say(right - 6, pt, amount, { color, bold, align: 'right' }); },
    paragraph(text) { for (const ln of wrapLines(text, 8, right - m - 6)) { p.room(8); p.say(m, 8, ln, { color: INK }); p.y -= 11; } },
    /** A band over the width with something in it that counts: a total, or the names of columns. */
    band(h, below) { p.draw(drawRect(m, p.y - below, right - m, h, BLUSH)); },
    rule(dy, color, width) { p.draw(drawLine(m, p.y + dy, right, p.y + dy, color, width)); },
    thanks(after) {
      p.room(20); p.say(cx, 12, `Thank you for choosing ${BUSINESS}.`, { bold: 'serif', color: ROSE, align: 'center' }); p.y -= 18;
      p.say(cx, 8.5, after, { color: INK, align: 'center' });
    },
    bytes: () => Uint8Array.from(assemble([...pages, { size: [W, H], content: p.content, images: p.images }]), (ch) => ch.charCodeAt(0) & 255) };
  p.say(cx, 30, BUSINESS.toUpperCase(), { bold: 'serif', color: ROSE, align: 'center' }); p.y -= 18;
  p.say(cx, 8.5, TAGLINE, { color: GREY, align: 'center' }); p.y -= 30;
  p.say(cx, 16, title, { bold: true, color: INK, align: 'center' }); p.y -= 26;
  return p;
}
/** Two blocks side by side under the title, [[text, how]] each: whom it is for, and its days. Moves on to what comes after. */
export function sides(p, left, other) {
  const col2 = p.cx + 4, top = p.y;
  for (const [x, lines] of [[p.m, left], [col2, other]]) lines.forEach(([t, how], i) => { p.draw(drawText(x, top - i * 12, 8.5, t, how)); });
  p.y = top - (Math.max(left.length, other.length) - 1) * 12 - 10;
  p.rule(0, '#e2dcda'); p.y -= 20;
}
/** Lines for the left block: a text that may be long, as wide as the block is. */
export const sideLines = (p, text, color = GREY) => (text ? wrapLines(text, 8.5, p.cx + 4 - p.m - 12).map((ln) => [ln, { color }]) : []);
export const NAMES = { bold: true, color: INK };
