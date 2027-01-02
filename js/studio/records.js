// What the Studio's records say together (story 11.2): one reading of everything a screen shows, so its parts agree and nothing
// is decrypted twice. Orders come with their price (kept apart, in the money scope), stock as its moves make it, and photos.
import { replay, noted } from './inventory.js';
import { ratesOf, pricingOf, methodsOf, materialPricing } from './settings.js';
import { orderIds, fromStock, receivables, journalFrom } from './books.js';
import { actualCost } from './reports.js';
import { clientFitting, nextOf } from './fittings.js';
import { R, fromJSON, toJSON, round, mul, pct, sum } from './money.js';
import { versionsOf } from './versions.js';
import { closingOf } from './closing.js';
import { dueNow } from './recurring.js';
import { reconciled } from './reconcile.js';
import { TYPES } from './store.js';
import { today } from '../day.js';

/** The production stages (§2B): the owner's own list, or the source's thirteen. The last is Delivered. */
export const DEFAULT_STAGES = Object.freeze(['Design approval', 'Pattern drafting', 'Toile/mock-up', 'Fitting', 'Pattern adjustment', 'Fabric cutting', 'Construction', 'Embellishment', 'Final fitting', 'Finishing', 'Quality inspection', 'Ready for release', 'Delivered']);

const once = (make) => { let v, made = false; return () => { if (!made) { v = make(); made = true; } return v; }; };
/** What the entry of a record is called in the journal, before its id (ledger.js). */
const ENTRY_OF = Object.freeze({ payment: 'pay', expense: 'exp', payable: 'ap', stock: 'buy', journal: 'own' });
const LISTED = Object.keys(TYPES).filter((t) => t !== 'file' && t !== 'document'); // photos and receipts are read one at a time
/**
 * Everything the person may see, read once: `all(type)` (also what was put away or voided), `live(type)`, `get(id)`, and what
 * follows from it, made when asked for. Money parts are empty for a role without the finance key: those records stay sealed.
 * `instead`: records as they would be after a change, in the place of those there are (closing.js guard).
 */
export async function readAll(st, { day = today(), instead = [] } = {}) {
  const ever = await st.lists(LISTED, { archived: true, deleted: true });
  for (const r of instead) if (ever[r.type]) { const i = ever[r.type].findIndex((x) => x.id === r.id); if (i < 0) ever[r.type].push(r); else ever[r.type][i] = r; }
  const there = (r) => !(r.archived && r.deleted), by = Object.fromEntries(LISTED.map((t) => [t, ever[t].filter(there)])), index = new Map(Object.values(by).flat().map((r) => [r.id, r]));
  const gone = new Map(Object.values(ever).flat().filter((r) => !there(r)).map((r) => [r.id, r])), deleted = (t) => [...gone.values()].filter((r) => r.type === t);
  const all = (t) => by[t], live = (t) => by[t].filter((r) => !r.archived);
  const idOf = orderIds(all('order')), prices = new Map(all('costing').filter((c) => c.kind === 'order').map((c) => [idOf(c), c]));
  const withPrice = (o) => { const c = prices.get(o.id) ?? (st.finance ? o : null); return { ...o, price: c?.price == null ? null : toJSON(round(fromJSON(c.price))), schedule: c?.schedule ?? null, cost: prices.get(o.id) ?? null }; };
  const D = {
    day, all, live, idOf, get: (id) => index.get(id) ?? null,
    /** What was deleted: in none of the others. Only for the log, the numbers that are not given twice (`ever`), and the names in what was recorded with it (`kept`). */
    gone, ever: (t) => ever[t], kept: (id) => index.get(id) ?? gone.get(id) ?? null,
    /** Orders with their price in whole centavos (null without money access): one agreed before 1.54.1 may keep a fraction nobody can pay. The cancelled ones only in allOrders. */
    allOrders: once(() => all('order').map(withPrice)), orders: once(() => D.allOrders().filter((o) => !o.archived)),
    /** Orders still being made. */
    active: once(() => D.orders().filter((o) => o.stage !== 'Delivered')),
    /** What belongs to order `id`, of one type. */
    of: (type, id) => live(type).filter((x) => idOf(x) === id),
    /** An order's next appointment (fittings.js), and a client's: the first of all of theirs. */
    nextFitting: (id) => nextOf(D.of('fitting', id)), fittingOf: (c) => clientFitting(c, { orders: D.active(), fits: (o) => D.of('fitting', o.id), day }),
    /** What an order cost against its price (reports.js), with what it was quoted from; for a role that sees money. */
    costOf: (o) => {
      const q = index.get(o.quotationId) ?? by.quotation.find((x) => x.number === o.quotation), made = q && (D.versions(q).find((v) => v.number === o.version)?.inputs ?? q.inputs);
      const overhead = made?.overhead || D.pricing().overhead, labor = made && fromJSON(made.labor);
      return actualCost({ order: { id: o.id, price: o.price ? fromJSON(o.price) : '0' }, state: D.state(), labor: D.of('costing', o.id).filter((c) => c.kind === 'labor').map((l) => ({ hours: fromJSON(l.hours), rate: fromJSON(l.rate) })),
        overhead, extras: D.of('expense', o.id).map((e) => fromJSON(e.amount)), estimate: made ? sum([fromJSON(made.material), labor, mul(labor, pct(overhead)), R(made.other || '0')]) : null });
    },
    /** The stock as its recorded moves make it, each move with the id of its order. */
    moves: once(() => live('stock').map((e) => ({ ...fromStock(e), order: idOf(e) }))), state: once(() => noted(replay(D.moves()), live('batch'))),
    rates: once(() => ratesOf(all('rate'), deleted('rate'))), pricing: once(() => pricingOf(all('setting'))), methods: once(() => methodsOf(live('setting'))), allMethods: once(() => methodsOf([...all('setting'), ...deleted('setting')])),
    /** The ways to pay one can choose, and the one a record has (`id`) when that is no longer among them. */
    methodsWith: (id) => { const now = D.methods(), was = !now.some(([k]) => k === id) && D.allMethods().find(([k]) => k === id); return was ? [was, ...now] : now; },
    /** The supplier of a purchase or a bill: by their record, or by a name they have or had. */
    supplierOf: (e) => index.get(e.supplierId) ?? (e.supplier ? live('supplier').find((s) => [s.name, ...(s.aka ?? [])].includes(e.supplier)) : null) ?? null,
    /** Purchases, the newest first, each with its supplier as they are called now. */
    purchases: once(() => live('stock').filter((e) => e.kind === 'purchase').map((e) => { const s = D.supplierOf(e); return s ? { ...e, supplier: s.name, supplierId: s.id } : e; }).sort((a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created))),
    material: (id) => materialPricing(D.kept(id), D.kept(`mat-${id}`)),
    stages: once(() => live('config').find((c) => c.key === 'stages')?.list ?? DEFAULT_STAGES),
    /** Every version of quotation `rec`, oldest first (versions.js). */
    versions: (rec) => versionsOf(rec, by.version.filter((v) => v.quotation === rec.id && !v.archived)),
    owed: once(() => receivables(D.orders(), live('payment'), day)),
    /** The closing in force, or null (closing.js); the recurring expenses that wait to be confirmed (recurring.js); which entries are on a finished statement (reconcile.js). */
    closing: once(() => closingOf(D)), due: once(() => dueNow(live('recurring'), all('expense'), day)), reconciled: once(() => reconciled(live('reconcile'))),
    /** The last day of the finished statement that a record's entry in the books is on, or ''. */
    onStatement: (r) => { const id = `${ENTRY_OF[r.type]}:${r.id}`, e = ENTRY_OF[r.type] && D.journal().find((x) => x.id === id); return e?.lines.map((l) => D.reconciled().get(`${l.account}|${id}`)).find(Boolean) ?? ''; },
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
