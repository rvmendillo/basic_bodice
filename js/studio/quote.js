// The client's quotation (story 11.0 §1K; spec studio-quotations): a PDF with the business's name, the client, the
// garment, the price and the terms, and never the internals (supplier prices, material costs, labor rates, profit,
// internal notes). A quotation is saved with its exact inputs and the method chosen, and revised as a new version.
import { R, php } from './money.js';
import { paymentPlan } from './ledger.js';
import { textPages, assemble } from '../pdf.js';

export const BUSINESS = 'TDR Atelier';
export const DEFAULT_TERMS = Object.freeze({ shares: Object.freeze(['50', '30', '20']), fittings: 2, validDays: 30, conditions: 'Prices are valid until the date shown. Work starts on the deposit. Changes to the design after approval may change the price.' });
const STAGES = ['deposit, to start', 'during production', 'before release'];

/** The quotation number: Q-<year>-<seq, 4 digits>[-r<revision>]. */
export const quoteNumber = (year, seq, rev = 0) => `Q-${year}-${String(seq).padStart(4, '0')}${rev ? `-r${rev}` : ''}`;

/** The client-facing lines only. `q`: { number, date, client: { name }, garment, design?, price, services[], terms, completion }. */
export function clientLines(q) {
  const t = { ...DEFAULT_TERMS, ...q.terms }, plan = paymentPlan(R(q.price), t.shares);
  const valid = new Date(new Date(q.date).getTime() + t.validDays * 864e5).toISOString().slice(0, 10);
  return [
    { text: 'Quotation', size: 18, bold: true, gap: 6 },
    { text: `${q.number} · issued ${q.date} · valid until ${valid}`, size: 10, color: '#555555' },
    { text: `For: ${q.client.name}`, size: 12, bold: true, gap: 12 },
    { text: `Garment: ${q.garment}`, size: 11 },
    ...(q.design ? [{ text: `Design reference: ${q.design}`, size: 11 }] : []),
    { text: `Price: ${php(R(q.price))}`, size: 16, bold: true, gap: 10 },
    { text: 'Included', size: 12, bold: true, gap: 10 },
    ...(q.services ?? []).map((s) => ({ text: `• ${s}`, size: 10, indent: 10 })),
    { text: `• ${t.fittings} fitting${t.fittings === 1 ? '' : 's'}`, size: 10, indent: 10 },
    { text: 'Payment', size: 12, bold: true, gap: 10 },
    ...plan.map((a, i) => ({ text: `${t.shares[i]}% ${STAGES[i] ?? ''}: ${php(a)}`.replace(/ :/, ':'), size: 10, indent: 10 })),
    { text: `Estimated completion: ${q.completion}`, size: 11, gap: 10 },
    { text: 'Terms and conditions', size: 12, bold: true, gap: 10 },
    { text: t.conditions, size: 9, color: '#444444' },
    { text: 'This quotation is not a BIR-registered sales invoice.', size: 8, color: '#777777', gap: 12 },
  ];
}
/** The PDF of a quotation, as bytes (readable on iPhone, iPad and desktop: plain text PDF, no images). */
export function quotationPdf(q, size = 'letter') {
  const s = assemble(textPages(clientLines(q), size, BUSINESS));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
/** A revision: a new version that keeps the earlier one untouched (its number, inputs and result). */
export function revise(versions, changes) {
  const last = versions[versions.length - 1], rev = versions.length;
  return [...versions, Object.freeze({ ...last, ...changes, rev, number: last.number.replace(/-r\d+$/, '') + `-r${rev}`, revisedFrom: last.number })];
}
