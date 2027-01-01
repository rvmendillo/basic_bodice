// The client's quotation (story 11.0 §1K and Appendix A; spec studio-quotations). The client sees the final price and what
// is included, never the internals (supplier prices, material costs, hours, labor rates, profit, internal notes). Laid out
// as the owner's sample: TDR Atelier header, prepared for, garment details with the design photo, price summary, payment
// schedule, inclusions, terms, thank-you. Versions and status are kept; the text form is for email and Messenger.
import { php, add, sum, round, ZERO } from './money.js';
import { paymentPlan } from './ledger.js';
import { assemble, drawText, drawRect, drawLine, drawImage, wrapLines, PAGE } from '../pdf.js';

export const BUSINESS = 'TDR Atelier';
export const TAGLINE = 'CUSTOM COUTURE • MADE WITH CARE';
export const ROSE = '#a3746d', BLUSH = '#f6eeeb', INK = '#333333', GREY = '#777777';
export const STATUSES = Object.freeze(['draft', 'sent', 'approved', 'declined']);
export const STAGE_NAMES = Object.freeze(['Reservation / deposit', 'During production', 'Before release']);
export const DEFAULT_INCLUSIONS = Object.freeze(['Two fitting sessions.', 'Standard alterations within the approved design.', 'Final garment inspection and pressing.']);
export const DEFAULT_TERMS = Object.freeze(['Production begins upon confirmation and receipt of the deposit.', 'Changes to the approved design may incur additional charges.',
  'Completion date will be confirmed upon order approval.', 'Final balance must be settled before garment release.']);
export const DEFAULTS = Object.freeze({ shares: Object.freeze(['50', '30', '20']), validDays: 10, inclusions: DEFAULT_INCLUSIONS, terms: DEFAULT_TERMS });
const GARMENT_FIELDS = [['silhouette', 'Silhouette'], ['neckline', 'Neckline'], ['fabric', 'Fabric'], ['details', 'Details'], ['length', 'Length'], ['includes', 'Includes']];

/** The quotation number: TDR-<year>-<seq, 3 digits>[-r<revision>]. */
export const quoteNumber = (year, seq, rev = 0) => `TDR-${year}-${String(seq).padStart(3, '0')}${rev ? `-r${rev}` : ''}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "January 10, 2027" from "2027-01-10". */
export const longDate = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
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
  return [`${BUSINESS} — Quotation ${q.number}`, `Prepared for ${q.client.name}`, `Date: ${longDate(q.date)} · Valid until ${longDate(f.validUntil)}`, '',
    (g.name ?? 'Custom garment').toUpperCase(), ...GARMENT_FIELDS.filter(([k]) => g[k]).map(([k, t]) => `${t}: ${g[k]}`), '',
    `Garment design and construction: ${php(f.base)}`, ...(f.services.length ? f.services.map((s) => `${s.name}: ${php(s.amount)}`) : [`Additional services: ${php(ZERO)}`]),
    `TOTAL QUOTATION: ${php(f.total)}`, '', 'Payment schedule', ...f.schedule.map((s) => `${s.share}% ${s.stage}: ${php(s.amount)}`), '',
    'Inclusions', ...(q.inclusions ?? DEFAULTS.inclusions).map((x) => `• ${x}`), '', 'Terms and conditions', ...(q.terms ?? DEFAULTS.terms).map((x) => `• ${x}`), '',
    `Thank you for choosing ${BUSINESS}.`].join('\n');
}

/**
 * The quotation PDF (Appendix A layout), as bytes. `image`: { jpeg (binary string), w, h } for the design photo or
 * sketch, or null for the "Insert image" box. A4, as the sample.
 */
export function quotationPdf(q, image = null, size = 'a4') {
  const [W, H] = PAGE[size], m = 50, f = figures(q), g = q.garment ?? {}, cx = W / 2, right = W - m;
  let c = '', y = H - 70;
  c += drawText(cx, y, 30, BUSINESS.toUpperCase(), { bold: 'serif', color: ROSE, align: 'center' }); y -= 18;
  c += drawText(cx, y, 8.5, TAGLINE, { color: GREY, align: 'center' }); y -= 30;
  c += drawText(cx, y, 16, 'QUOTATION', { bold: true, color: INK, align: 'center' }); y -= 26;
  c += drawText(m + 6, y, 7.5, `QUOTATION NO. ${q.number}`, { color: GREY }); y -= 26;
  const col2 = cx + 4;
  c += drawText(m, y, 8.5, 'PREPARED FOR', { bold: true, color: INK }) + drawText(col2, y, 8.5, 'QUOTATION DATE', { bold: true, color: INK }); y -= 12;
  c += drawText(m, y, 8.5, q.client.name, { color: INK }) + drawText(col2, y, 8.5, longDate(q.date), { color: INK }); y -= 12;
  c += (q.client.contact ? drawText(m, y, 8.5, `Client contact: ${q.client.contact}`, { color: GREY }) : '') + drawText(col2, y, 8.5, 'VALID UNTIL', { bold: true, color: INK }); y -= 12;
  c += drawText(col2, y, 8.5, longDate(f.validUntil), { color: INK }); y -= 10;
  c += drawLine(m, y, right, y, '#e2dcda'); y -= 20;
  const head = (t) => { c += drawText(m + 6, y, 9, t, { bold: true, color: ROSE }); y -= 14; };
  head('GARMENT DETAILS');
  const box = { x: m, y: y - 112, w: 90, h: 112 };
  const images = [];
  if (image) {
    const k = Math.min(box.w / image.w, box.h / image.h), w = image.w * k, h = image.h * k;
    images.push(image); c += drawImage(1, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
  } else {
    c += drawRect(box.x, box.y, box.w, box.h, BLUSH, '#e9cfcb');
    c += drawText(box.x + box.w / 2, box.y + 64, 8, 'DESIGN', { bold: true, color: INK, align: 'center' }) + drawText(box.x + box.w / 2, box.y + 53, 8, 'PHOTO', { bold: true, color: INK, align: 'center' });
    c += drawText(box.x + box.w / 2, box.y + 42, 6.5, 'Insert image', { color: INK, align: 'center' });
  }
  let gy = y - 4;
  c += drawText(box.x + box.w + 18, gy, 8.5, (g.name ?? 'Custom garment').toUpperCase(), { bold: true, color: INK }); gy -= 11.5;
  for (const [k, t] of GARMENT_FIELDS) if (g[k]) for (const ln of wrapLines(`${t}: ${g[k]}`, 8.5, right - box.x - box.w - 24)) { c += drawText(box.x + box.w + 18, gy, 8.5, ln, { color: INK }); gy -= 11.5; }
  y = Math.min(box.y, gy) - 22;
  head('PRICE SUMMARY'); y -= 4;
  const row = (label, amount, opt = {}) => { c += drawText(m + 6, y, opt.size ?? 8.5, label, { color: opt.color ?? INK, bold: opt.bold }) + drawText(right - 6, y, opt.size ?? 8.5, php(amount), { color: opt.color ?? INK, bold: opt.bold, align: 'right' }); };
  row('Garment design and construction', f.base); y -= 22;
  if (f.services.length) for (const s of f.services) { row(s.name, s.amount); y -= 22; } else { row('Additional services', ZERO); y -= 22; }
  c += drawLine(m, y + 14, right, y + 14, '#d9b7b2', 0.9);
  c += drawRect(m, y - 9, right - m, 24, BLUSH); row('TOTAL QUOTATION', f.total, { size: 11.5, bold: true, color: ROSE }); y -= 34;
  head('PAYMENT SCHEDULE');
  c += drawRect(m, y - 6, right - m, 19, BLUSH) + drawText(m + 6, y, 8, 'Payment stage', { bold: true, color: INK }) + drawText(right - 6, y, 8, 'Amount', { bold: true, color: INK, align: 'right' });
  c += drawLine(m, y - 6, right, y - 6, '#dddddd'); y -= 22;
  for (const s of f.schedule) { row(`${s.share}% ${s.stage}`, s.amount); y -= 20; }
  y -= 4; head('INCLUSIONS');
  for (const x of q.inclusions ?? DEFAULTS.inclusions) for (const ln of wrapLines(`• ${x}`, 8, right - m - 6)) { c += drawText(m, y, 8, ln, { color: INK }); y -= 11; }
  y -= 8; head('TERMS AND CONDITIONS');
  for (const x of q.terms ?? DEFAULTS.terms) for (const ln of wrapLines(`• ${x}`, 8, right - m - 6)) { c += drawText(m, y, 8, ln, { color: INK }); y -= 11; }
  y -= 22;
  c += drawText(cx, y, 12, `Thank you for choosing ${BUSINESS}.`, { bold: 'serif', color: ROSE, align: 'center' }); y -= 18;
  c += drawText(cx, y, 8.5, 'We look forward to creating something beautiful for you.', { color: INK, align: 'center' });
  const s = assemble([{ size: [W, H], content: c, images }]);
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 255);
}

/**
 * A new version of a quotation: the earlier stays as it was (its number, figures and status). `changes` replace fields;
 * the new version is a draft again with its own number (…-r1, -r2).
 */
export function revise(versions, changes) {
  const last = versions[versions.length - 1], rev = versions.length;
  return [...versions, Object.freeze({ ...last, ...changes, rev, status: 'draft', number: `${last.number.replace(/-r\d+$/, '')}-r${rev}`, revisedFrom: last.number })];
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
