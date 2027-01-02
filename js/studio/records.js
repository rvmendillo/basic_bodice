// What the Studio's records say together (story 11.2): one reading of everything a screen shows, so its parts agree and nothing
// is decrypted twice. Orders come with their price (kept apart, in the money scope), stock as its moves make it, and photos.
import { replay, noted } from './inventory.js';
import { ratesOf, pricingOf, methodsOf, materialPricing } from './settings.js';
import { orderIds, fromStock, receivables, journalFrom } from './books.js';
import { actualCost } from './reports.js';
import { R, fromJSON, toJSON, round, mul, pct, sum } from './money.js';
import { versionsOf } from './versions.js';
import { TYPES } from './store.js';
import { today } from '../day.js';

/** The production stages (§2B): the owner's own list, or the source's thirteen. The last is Delivered. */
export const DEFAULT_STAGES = Object.freeze(['Design approval', 'Pattern drafting', 'Toile/mock-up', 'Fitting', 'Pattern adjustment', 'Fabric cutting', 'Construction', 'Embellishment', 'Final fitting', 'Finishing', 'Quality inspection', 'Ready for release', 'Delivered']);

const once = (make) => { let v, made = false; return () => { if (!made) { v = make(); made = true; } return v; }; };
const LISTED = Object.keys(TYPES).filter((t) => t !== 'file' && t !== 'document'); // photos and receipts are read one at a time
/**
 * Everything the person may see, read once: `all(type)` (also what was put away or cancelled), `live(type)`, `get(id)`, and what
 * follows from it, made when asked for. Money parts are empty for a role without the finance key: those records stay sealed.
 */
export async function readAll(st, { day = today() } = {}) {
  const by = await st.lists(LISTED, { archived: true }), index = new Map(Object.values(by).flat().map((r) => [r.id, r]));
  const all = (t) => by[t], live = (t) => by[t].filter((r) => !r.archived);
  const idOf = orderIds(all('order')), prices = new Map(all('costing').filter((c) => c.kind === 'order').map((c) => [idOf(c), c]));
  const withPrice = (o) => { const c = prices.get(o.id) ?? (st.finance ? o : null); return { ...o, price: c?.price == null ? null : toJSON(round(fromJSON(c.price))), schedule: c?.schedule ?? null, cost: prices.get(o.id) ?? null }; };
  const D = {
    day, all, live, idOf, get: (id) => index.get(id) ?? null,
    /** Orders with their price in whole centavos (null without money access): one agreed before 1.54.1 may keep a fraction nobody can pay. The cancelled ones only in allOrders. */
    allOrders: once(() => all('order').map(withPrice)), orders: once(() => D.allOrders().filter((o) => !o.archived)),
    /** Orders still being made. */
    active: once(() => D.orders().filter((o) => o.stage !== 'Delivered')),
    /** What belongs to order `id`, of one type. */
    of: (type, id) => live(type).filter((x) => idOf(x) === id),
    /** An order's next appointment: the last one arranged, unless a fitting was recorded on that day or later; or null. */
    nextFitting: (id) => { const fits = D.of('fitting', id), next = fits.filter((f) => f.next).sort((a, b) => a.date.localeCompare(b.date)).at(-1); return next && !fits.some((f) => f.date >= next.next) ? next : null; },
    /** What an order cost against its price (reports.js), with what it was quoted from; for a role that sees money. */
    costOf: (o) => {
      const q = index.get(o.quotationId) ?? by.quotation.find((x) => x.number === o.quotation), made = q && (D.versions(q).find((v) => v.number === o.version)?.inputs ?? q.inputs);
      const overhead = made?.overhead || D.pricing().overhead, labor = made && fromJSON(made.labor);
      return actualCost({ order: { id: o.id, price: o.price ? fromJSON(o.price) : '0' }, state: D.state(), labor: D.of('costing', o.id).filter((c) => c.kind === 'labor').map((l) => ({ hours: fromJSON(l.hours), rate: fromJSON(l.rate) })),
        overhead, extras: D.of('expense', o.id).map((e) => fromJSON(e.amount)), estimate: made ? sum([fromJSON(made.material), labor, mul(labor, pct(overhead)), R(made.other || '0')]) : null });
    },
    /** The stock as its recorded moves make it, each move with the id of its order. */
    moves: once(() => live('stock').map((e) => ({ ...fromStock(e), order: idOf(e) }))), state: once(() => noted(replay(D.moves()), live('batch'))),
    rates: once(() => ratesOf(all('rate'))), pricing: once(() => pricingOf(all('setting'))), methods: once(() => methodsOf(live('setting'))), allMethods: once(() => methodsOf(all('setting'))),
    /** The supplier of a purchase or a bill: by their record, or by a name they have or had. */
    supplierOf: (e) => index.get(e.supplierId) ?? (e.supplier ? live('supplier').find((s) => [s.name, ...(s.aka ?? [])].includes(e.supplier)) : null) ?? null,
    /** Purchases, the newest first, each with its supplier as they are called now. */
    purchases: once(() => live('stock').filter((e) => e.kind === 'purchase').map((e) => { const s = D.supplierOf(e); return s ? { ...e, supplier: s.name, supplierId: s.id } : e; }).sort((a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created))),
    material: (id) => materialPricing(index.get(id), index.get(`mat-${id}`)),
    stages: once(() => live('config').find((c) => c.key === 'stages')?.list ?? DEFAULT_STAGES),
    /** Every version of quotation `rec`, oldest first (versions.js). */
    versions: (rec) => versionsOf(rec, by.version.filter((v) => v.quotation === rec.id && !v.archived)),
    owed: once(() => receivables(D.orders(), live('payment'), day)),
    journal: once(() => journalFrom({ orders: D.allOrders(), payments: all('payment'), expenses: all('expense'), payables: all('payable'), stock: all('stock'), journals: all('journal'), materials: all('material') })),
  };
  return D;
}
/**
 * An order that still carries its price from before 1.50 has it moved out, once, by a role that holds the finance key: an order
 * record, which every role reads, never holds money (constitution VII).
 */
export async function movePrices(st, D) {
  const old = st.finance ? D.all('order').filter((o) => o.price != null) : [];
  for (const o of old) {
    if (!D.all('costing').some((c) => c.kind === 'order' && D.idOf(c) === o.id)) await st.create('costing', { kind: 'order', order: o.number, orderId: o.id, price: o.price, schedule: o.schedule ?? [] });
    await st.update(o.id, { price: null, schedule: null });
  }
  return old.length;
}
