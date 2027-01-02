// A quotation's versions (story 11.2; spec studio-quotations). Each version is a record of its own: revisions made on two
// devices are both kept, and a change to one never writes over another. A quotation keeps the first version inside it, as
// made; versions from before 1.55 are all inside it and stay as they are. What changes in one of those is kept in a record
// named after it (`<quotation>.<rev>`), read over it.
import { php, toJSON, fromJSON, round } from './money.js';
import * as Q from './quote.js';
import { photosOf } from './photos.js';

/** A version's status: the furthest it got on any device: approved or declined (the later of the two), sent, or draft. */
function reached(v) {
  const ends = ['approved', 'declined'].filter((s) => v[`${s}At`]);
  if (ends.length === 2) return v.approvedAt === v.declinedAt ? (v.status === 'declined' ? 'declined' : 'approved') : v.approvedAt > v.declinedAt ? 'approved' : 'declined';
  return ends[0] ?? (v.sentAt || v.status === 'sent' ? 'sent' : v.status ?? 'draft');
}
/** Every version of quotation `rec`, oldest first; `records`: its version records. Each has its record's `id`, whether or not that is there yet. */
export function versionsOf(rec, records) {
  const over = new Map(records.map((r) => [r.id, r])), out = [];
  for (const v of rec.versions ?? []) { const id = `${rec.id}.${v.rev ?? 0}`; out.push({ ...v, ...over.get(id), id, created: rec.created }); over.delete(id); }
  out.push(...[...over.values()].filter((v) => v.number && v.garment)); // a change to a version that has not arrived yet waits for it
  return out.map((v) => ({ ...v, status: reached(v) })).sort((a, b) => a.rev - b.rev || String(a.created).localeCompare(String(b.created)));
}
/** What the client sees of a version, as quote.js reads it: exact amounts, their name and contact. */
export const view = (rec, v) => ({ ...v, price: fromJSON(v.price), services: (v.services ?? []).map((s) => ({ name: s.name, amount: fromJSON(s.amount) })),
  client: { name: v.clientName || rec.clientName, contact: v.contact ?? rec.contact ?? '' } });
/** Its status to show: a sent one past its validity has expired. */
export const statusOf = (rec, v, day) => (v.status === 'sent' && Q.figures(view(rec, v)).validUntil < day ? 'expired' : v.status);

/** Change a version: only what is given, in its own record. */
export const saveVersion = (st, rec, v, changes) => st.save('version', v.id, { quotation: rec.id, rev: v.rev, ...changes });
const CLIENT_SIDE = ['garment', 'price', 'services', 'inclusions', 'terms', 'shares', 'validDays', 'completion', 'fittings', 'image', 'clientName', 'contact', 'method', 'inputs', 'design'];
/** A new version from `v`, a draft dated `date` with `changes`; the one it comes from stays as it was. `versions`: every one there ever was, for its number is not given again. */
export async function revise(st, rec, versions, v, changes, date) {
  const rev = Math.max(...versions.map((x) => x.rev)) + 1, number = Q.quoteNumber(rec.year, rec.seq, rev);
  const made = await st.create('version', { ...Object.fromEntries(CLIENT_SIDE.filter((k) => v[k] !== undefined).map((k) => [k, v[k]])), ...changes, quotation: rec.id, rev, number, date, status: 'draft', revisedFrom: v.number });
  await st.update(rec.id, { status: 'draft' });
  return made;
}
/** A version sent, approved or declined on `date` (forward only; quote.js). */
export async function mark(st, rec, v, status, date) {
  Q.setStatus(v, status, date);
  await saveVersion(st, rec, v, { status, [`${status}At`]: date });
  await st.update(rec.id, { status }); // read by a device that is not updated yet
}

/**
 * What a quotation takes from design `d`: { details (what the client reads about the garment), image (its first picture,
 * named by its own record), design }; nothing without one.
 */
export async function fromDesign(st, d) {
  if (!d) return {};
  const p = photosOf(d)[0], file = p && (p.file ?? (await st.create('file', { kind: 'image', url: p.url, w: p.w, h: p.h })).id);
  const details = { silhouette: d.silhouette, neckline: d.neckline, fabric: d.fabrics, details: [d.sleeves, d.skirt, d.embellishment].filter(Boolean).join(', ') };
  return { design: d.id, details: Object.fromEntries(Object.entries(details).filter(([, v]) => v)), image: p ? { file, w: p.w, h: p.h } : null };
}

/**
 * A new quotation from a costing: its first version, a draft with the chosen price (to the centavo), the sample's inclusions and terms,
 * 50/30/20, two fittings, valid 10 days. The costing is kept with it for the owner, never on what the client sees.
 */
export async function createQuote(st, quotations, { client, garment, price, method, inputs, date, details = {}, image = null, design = null }) {
  const year = Number(date.slice(0, 4)), seq = Math.max(0, ...quotations.filter((q) => q.year === year).map((q) => q.seq ?? 0)) + 1, number = Q.quoteNumber(year, seq);
  const v = { rev: 0, number, date, status: 'draft', garment: { name: garment || 'Custom garment', ...details }, price: toJSON(round(price)), services: [], inclusions: [...Q.DEFAULT_INCLUSIONS],
    terms: [...Q.DEFAULT_TERMS], shares: [...Q.DEFAULTS.shares], validDays: Q.DEFAULTS.validDays, image, design };
  return st.create('quotation', { number, year, seq, client: client.id, clientName: client.name, contact: client.phone || client.email || '', email: client.email || '', status: 'draft', versions: [v], method, inputs });
}

/**
 * Two devices offline can each make TDR-2027-001, or a second version of one quotation. After the sync the later draft
 * takes the next free number; one that was sent keeps its number, for the client has it. `versions(rec)`: versionsOf() with
 * its records; `ever(type)`: those that were deleted too, for their numbers are not given again. Returns how many were given a
 * new number.
 */
export async function renumber(st, quotations, versions, ever = () => []) {
  const all = quotations.map((rec) => ({ rec, vs: versions(rec) })), drafts = ({ vs }) => vs.every((v) => v.status === 'draft'), seen = new Set();
  all.sort((a, b) => drafts(a) - drafts(b) || String(a.rec.created).localeCompare(String(b.rec.created)) || a.rec.id.localeCompare(b.rec.id)); // the sent ones have their number first
  let n = 0;
  for (const { rec: r, vs } of all) {
    if (seen.has(r.number) && drafts({ vs })) {
      const seq = Math.max(...[...quotations, ...ever('quotation')].filter((q) => q.year === r.year).map((q) => q.seq ?? 0)) + 1, number = Q.quoteNumber(r.year, seq);
      await st.update(r.id, { number, seq });
      for (const v of vs) { v.number = Q.quoteNumber(r.year, seq, v.rev); await saveVersion(st, r, v, { number: v.number }); }
      Object.assign(r, { number, seq }); n++;
    }
    seen.add(r.number);
    const revs = new Set();
    for (const v of [...vs.filter((x) => x.status !== 'draft'), ...vs.filter((x) => x.status === 'draft')]) {
      if (revs.has(v.rev) && v.status === 'draft') {
        const rev = Math.max(...[...vs, ...ever('version').filter((x) => x.quotation === r.id)].map((x) => x.rev)) + 1, number = Q.quoteNumber(r.year, r.seq, rev);
        await st.update(v.id, { rev, number }); Object.assign(v, { rev, number }); n++;
      }
      revs.add(v.rev);
    }
  }
  return n;
}

/** The order a quotation became, or null; more than one when two devices made it at the same time. */
export const ordersOf = (rec, orders) => orders.filter((o) => (o.quotationId ? o.quotationId === rec.id : o.quotation === rec.number));
/**
 * The production order of an approved version: its id comes from the quotation, so the same order made on two devices is one.
 * The price and the payment schedule go in a record of their own, sealed with the finance key (constitution VII).
 */
export async function makeOrder(st, rec, v, { date, stage, measurement = null }) {
  const f = Q.figures(view(rec, v)), number = rec.number.replace(/^TDR-/, 'ORD-'), id = `order-${rec.id}`, taken = await st.get(id);
  const o = await st.create('order', { ...(taken ? {} : { id }), number, quotation: rec.number, quotationId: rec.id, version: v.number, client: rec.client, clientName: view(rec, v).client.name, garment: v.garment?.name ?? 'Custom garment',
    date, stage, completion: v.completion ?? '', design: v.design ?? null, measurement });
  await st.save('costing', `price-${o.id}`, { kind: 'order', order: number, orderId: o.id, ...priceFields(f) });
  return o;
}
const priceFields = (f) => ({ price: toJSON(f.total), schedule: f.schedule.map((s) => ({ share: s.share, stage: s.stage, amount: toJSON(s.amount) })) });
/** The client approved a newer version of an order already made: the order takes its price from `date` on, and the difference is posted then. */
export async function repriceOrder(st, rec, v, order, date) {
  const f = Q.figures(view(rec, v)), cost = order.cost;
  await st.save('costing', cost?.id ?? `price-${order.id}`, { kind: 'order', order: order.number, orderId: order.id, ...priceFields(f), ...(cost ? { changes: [...(cost.changes ?? []), { at: date, from: cost.price, version: v.number }] } : {}) });
  await st.update(order.id, { version: v.number, garment: v.garment?.name ?? order.garment, completion: v.completion ?? order.completion ?? '' });
}
/** One line about a quotation, for a list. */
export const summary = (rec, v, day) => `${v.number} · ${view(rec, v).client.name} · ${v.garment?.name ?? 'Custom garment'} · ${php(Q.figures(view(rec, v)).total)} · ${statusOf(rec, v, day)}`;
