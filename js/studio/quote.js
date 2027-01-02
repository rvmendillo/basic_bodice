// The client's quotation (story 11.0 §1K and Appendix A; spec studio-quotations). The client sees the final price and what
// is included, never the internals (supplier prices, material costs, hours, labor rates, profit, internal notes). Laid out
// as the owner's sample: TDR Atelier header, prepared for, garment details with the design photo, price summary, payment
// schedule, inclusions, terms, thank-you. Versions and status are kept; the text form is for email and Messenger.
import { amount, toJSON, php, add, sum, cmp, round, ZERO } from './money.js';
import { paymentPlan } from './ledger.js';
import { drawText, drawRect, drawImage, wrapLines } from '../pdf.js';
import { BUSINESS, TAGLINE, ROSE, BLUSH, INK, GREY, NAMES, longDate, missing, paper, sides, sideLines } from './paper.js';
export { BUSINESS, TAGLINE, longDate };

export const STATUSES = Object.freeze(['draft', 'sent', 'approved', 'declined']);
export const STAGE_NAMES = Object.freeze(['Reservation / deposit', 'During production', 'Before release']);
export const DEFAULT_INCLUSIONS = Object.freeze(['Two fitting sessions.', 'Standard alterations within the approved design.', 'Final garment inspection and pressing.']);
export const DEFAULT_TERMS = Object.freeze(['Production begins upon confirmation and receipt of the deposit.', 'Changes to the approved design may incur additional charges.',
  'Completion date will be confirmed upon order approval.', 'Final balance must be settled before garment release.']);
export const DEFAULTS = Object.freeze({ shares: Object.freeze(['50', '30', '20']), validDays: 10, fittings: 2, inclusions: DEFAULT_INCLUSIONS, terms: DEFAULT_TERMS });
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const FITTINGS = new RegExp(`^(${COUNT.join('|')}|\\d+) fitting sessions?\\.?$`, 'i');
/** The inclusion that says how many fittings the price has. */
export const fittingLine = (n) => `${COUNT[n] ?? n} fitting session${n === 1 ? '' : 's'}.`;
/** How many fittings the inclusions say the price has (0 when they say nothing). */
export function fittingsIn(inclusions) {
  const m = inclusions.map((x) => x.trim().match(FITTINGS)).find(Boolean), i = m ? COUNT.findIndex((c) => c.toLowerCase() === m[1].toLowerCase()) : 0;
  return i < 0 ? Number(m[1]) : i;
}
/** The inclusions with `n` fittings: the line changed where it stands, first when there was none, gone for 0. */
export function withFittings(inclusions, n) {
  const i = inclusions.findIndex((x) => FITTINGS.test(x.trim())), line = n ? [fittingLine(n)] : [];
  return i < 0 ? [...line, ...inclusions] : [...inclusions.slice(0, i), ...line, ...inclusions.slice(i + 1)];
}
const GARMENT_FIELDS = [['silhouette', 'Silhouette'], ['neckline', 'Neckline'], ['fabric', 'Fabric'], ['details', 'Details'], ['length', 'Length'], ['includes', 'Includes']];

/** The quotation number: TDR-<year>-<seq, 3 digits>[-r<revision>]. */
export const quoteNumber = (year, seq, rev = 0) => `TDR-${year}-${String(seq).padStart(3, '0')}${rev ? `-r${rev}` : ''}`;
export const addDays = (iso, days) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 864e5).toISOString().slice(0, 10);

/**
 * The client-facing figures of a quotation `q`: { base (garment design and construction), services [{ name, amount }],
 * total, schedule [{ share, stage, amount }], validUntil }. Every amount is whole centavos: the lines add up to the total,
 * and so do the schedule's parts.
 */
export function figures(q) {
  const base = round(q.price), services = (q.services ?? []).map((s) => ({ name: s.name, amount: round(s.amount ?? 0) }));
  const extra = sum(services.map((s) => s.amount)), total = add(base, extra), shares = q.shares ?? DEFAULTS.shares, plan = paymentPlan(total, shares);
  return Object.freeze({ base, extra, services, total, schedule: shares.map((s, i) => ({ share: s, stage: (q.stageNames ?? STAGE_NAMES)[i] ?? `Payment ${i + 1}`, amount: plan[i] })),
    validUntil: q.validUntil ?? addDays(q.date, q.validDays ?? DEFAULTS.validDays) });
}

/** The quotation as plain text (an email or a Messenger message): the client's figures only. */
export function clientText(q) {
  const f = figures(q), g = q.garment ?? {};
  return [`${BUSINESS} — Quotation ${q.number}`, `Prepared for ${q.client.name}`, `Date: ${longDate(q.date)} · Valid until ${longDate(f.validUntil)}`, ...(q.completion ? [`Estimated completion: ${q.completion}`] : []), '',
    (g.name ?? 'Custom garment').toUpperCase(), ...GARMENT_FIELDS.filter(([k]) => g[k]).map(([k, t]) => `${t}: ${g[k]}`), '',
    `Garment design and construction: ${php(f.base)}`, ...(f.services.length ? f.services.map((s) => `${s.name}: ${php(s.amount)}`) : [`Additional services: ${php(ZERO)}`]),
    `TOTAL QUOTATION: ${php(f.total)}`, '', 'Payment schedule', ...f.schedule.map((s) => `${s.share}% ${s.stage}: ${php(s.amount)}`), '',
    'Inclusions', ...(q.inclusions ?? DEFAULTS.inclusions).map((x) => `• ${x}`), '', 'Terms and conditions', ...(q.terms ?? DEFAULTS.terms).map((x) => `• ${x}`), '',
    `Thank you for choosing ${BUSINESS}.`].join('\n');
}

/** What the client would read as "?" in the PDF: letters its fonts do not have (Chinese, Arabic, emoji). '' when there are none. */
export const notPrintable = (q) => missing(clientText(q));
/**
 * The quotation PDF (Appendix A layout), as bytes. `image`: { jpeg (binary string), w, h } for the design photo or
 * sketch, or null for the "Insert image" box. A4, as the sample; a long one goes on on the next page.
 */
export function quotationPdf(q, image = null, size = 'a4') {
  const f = figures(q), g = q.garment ?? {}, p = paper('QUOTATION', `QUOTATION NO. ${q.number}`, size), { m, right } = p;
  p.say(m + 6, 7.5, `QUOTATION NO. ${q.number}`, { color: GREY }); p.y -= 26;
  sides(p, [['PREPARED FOR', NAMES], ...sideLines(p, q.client.name, INK), ...sideLines(p, q.client.contact && `Client contact: ${q.client.contact}`), ...sideLines(p, q.completion && `Estimated completion: ${q.completion}`)],
    [['QUOTATION DATE', NAMES], [longDate(q.date), { color: INK }], ['VALID UNTIL', NAMES], [longDate(f.validUntil), { color: INK }]]);
  p.head('GARMENT DETAILS');
  const box = { x: m, y: p.y - 112, w: 90, h: 112 };
  if (image) {
    const k = Math.min(box.w / image.w, box.h / image.h), w = image.w * k, h = image.h * k;
    p.images.push(image); p.draw(drawImage(1, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h));
  } else {
    p.draw(drawRect(box.x, box.y, box.w, box.h, BLUSH, '#e9cfcb'));
    for (const [dy, pt, text, bold] of [[64, 8, 'DESIGN', true], [53, 8, 'PHOTO', true], [42, 6.5, 'Insert image', false]]) p.draw(drawText(box.x + box.w / 2, box.y + dy, pt, text, { bold, color: INK, align: 'center' }));
  }
  const at = box.x + box.w + 18, wide = right - box.x - box.w - 24;
  p.y -= 4;
  for (const ln of wrapLines((g.name ?? 'Custom garment').toUpperCase(), 8.5, wide, true)) { p.say(at, 8.5, ln, NAMES); p.y -= 11.5; }
  for (const [k, t] of GARMENT_FIELDS) if (g[k]) for (const ln of wrapLines(`${t}: ${g[k]}`, 8.5, wide)) { p.say(at, 8.5, ln, { color: INK }); p.y -= 11.5; }
  p.y = Math.min(box.y, p.y) - 22;
  p.head('PRICE SUMMARY'); p.y -= 4;
  const TOTAL = 46; // the room of the last line with the total under it: they stay on one page
  for (const [i, s] of [{ name: 'Garment design and construction', amount: f.base }, ...(f.services.length ? f.services : [{ name: 'Additional services', amount: ZERO }])].entries()) {
    const lines = wrapLines(s.name, 8.5, right - m - 110), more = (lines.length - 1) * 11;
    p.room(10 + more + (i === Math.max(f.services.length, 1) ? TOTAL : 0)); p.figure(lines[0], php(s.amount));
    lines.slice(1).forEach((ln, k) => { p.draw(drawText(m + 6, p.y - (k + 1) * 11, 8.5, ln, { color: INK })); }); p.y -= 22 + more;
  }
  p.rule(14, '#d9b7b2', 0.9);
  p.band(24, 9); p.figure('TOTAL QUOTATION', php(f.total), { size: 11.5, bold: true, color: ROSE }); p.y -= 34;
  p.head('PAYMENT SCHEDULE', 72); p.y -= 4;
  p.band(19, 6); p.say(m + 6, 8, 'Payment stage', NAMES); p.say(right - 6, 8, 'Amount', { ...NAMES, align: 'right' });
  p.rule(-6, '#dddddd'); p.y -= 22;
  for (const s of f.schedule) { p.room(10); p.figure(`${s.share}% ${s.stage}`, php(s.amount)); p.y -= 20; }
  p.y -= 4; p.head('INCLUSIONS');
  for (const x of q.inclusions ?? DEFAULTS.inclusions) p.paragraph(`• ${x}`);
  p.y -= 8; p.head('TERMS AND CONDITIONS');
  for (const x of q.terms ?? DEFAULTS.terms) p.paragraph(`• ${x}`);
  p.y -= 22; p.thanks('We look forward to creating something beautiful for you.');
  return p.bytes();
}

/** A status change (draft → sent → approved or declined), refused when it goes back. */
export function setStatus(q, status, at) {
  if (!STATUSES.includes(status)) throw new RangeError(`Not a status: ${status}`);
  const order = { draft: 0, sent: 1, approved: 2, declined: 2 };
  if (order[status] < order[q.status ?? 'draft']) throw new Error(`A ${q.status} quotation cannot go back to ${status}: make a new version.`);
  return Object.freeze({ ...q, status, [`${status}At`]: at });
}
/** A JPEG for the PDF from a canvas-made data URL: { jpeg (binary string), w, h }. */
export function jpegFromDataUrl(url, w, h) {
  const b = atob(String(url).split(',')[1] ?? '');
  if (!b.startsWith('\xff\xd8')) throw new TypeError('Not a JPEG image.');
  return { jpeg: b, w, h };
}

// ---------- what is typed in the editor ----------
/** Lines of a text, trimmed, without the empty ones. */
export const linesOf = (s) => String(s ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
/** The services typed one per line ("Rush finishing = 1500"), each with its exact amount. */
export function parseServices(text) {
  return linesOf(text).map((ln) => {
    const m = ln.match(/^(.*?)\s*[=:]\s*₱?\s*([\d,.]+)\s*$/);
    if (!m || !m[1]) throw new Error(`"${ln}": type a service as Name = amount.`);
    return { name: m[1], amount: toJSON(amount(m[2], m[1])) };
  });
}
/** The payment shares typed as "50/30/20": they must add up to 100. */
export function parseShares(text) {
  const s = String(text).split(/[/,\s]+/).filter(Boolean);
  if (!s.length || s.some((x) => !/^\d+(\.\d+)?$/.test(x)) || cmp(sum(s), 100) !== 0) throw new Error('The payment shares must add up to 100 (for example 50/30/20).');
  return s;
}
/** A whole number of something (days, fittings), `least` to `most`. */
export function parseCount(s, what, least, most) {
  const n = Number(s);
  if (!/^\d+$/.test(String(s).trim()) || n < least || n > most) throw new Error(`${what}: a whole number from ${least} to ${most}.`);
  return n;
}
