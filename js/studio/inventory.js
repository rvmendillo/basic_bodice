// Inventory in purchase batches (story 11.0 §1G, rules 5–8, 12): stock is derived from immutable events, never
// edited. Each purchase is its own batch with its own price; a withdrawal names its batch or takes the oldest first
// (FIFO); a remnant goes back to its batch (never a new purchase); wastage and damage are recorded once. An event id
// applied twice counts once, so a double tap or a sync replay never deducts twice.
import { R, add, sub, mul, cmp, sum, fixed, ZERO } from './money.js';

const KINDS = new Set(['purchase', 'withdrawal', 'remnant', 'wastage', 'adjustment']);
/**
 * Apply events in order: { id, kind, material, at, qty, … }.
 *   purchase: batch (its id), price (per purchase unit), unitsBought, supplier, lot, location, width, colour
 *   withdrawal: qty (purchase units), order, batch? (FIFO when absent)
 *   remnant: batch, qty (back into the batch, usable)
 *   wastage: batch, qty, reason ('damaged' | 'unusable' | 'wastage'), fromStock (damaged in storage: taken out of stock)
 *   adjustment: batch, qty (+/−), note (required)
 * Returns { batches: Map(id → batch), moves: [{ event, batch, qty, cost }], applied: Set(event ids), problems }.
 */
export function applyEvents(events, { batches = new Map(), applied = new Set(), moves = [], problems = [] } = {}) {
  const out = { batches: new Map([...batches].map(([k, b]) => [k, { ...b }])), applied: new Set(applied), moves: [...moves], problems: [...problems] };
  for (const e of events) {
    if (!e?.id || !KINDS.has(e.kind)) throw new TypeError(`Not a stock event: ${JSON.stringify(e?.kind)}`);
    if (out.applied.has(e.id)) continue; // already applied: once only
    const qty = R(e.qty ?? 0);
    if (e.kind === 'purchase') {
      if (out.batches.has(e.batch)) throw new Error(`Batch ${e.batch} already exists.`);
      if (cmp(qty, ZERO) <= 0) throw new RangeError('A purchase must be of more than nothing.');
      out.batches.set(e.batch, { id: e.batch, material: e.material, price: R(e.price), bought: qty, left: qty, at: e.at, supplier: e.supplier ?? '', lot: e.lot ?? '', location: e.location ?? '', width: e.width ?? null, colour: e.colour ?? '', status: 'usable' });
      out.moves.push({ event: e.id, kind: 'purchase', batch: e.batch, qty, cost: mul(qty, R(e.price)) });
    } else if (e.kind === 'withdrawal') {
      let need = qty;
      if (cmp(need, ZERO) <= 0) throw new RangeError('A withdrawal must be of more than nothing.');
      const pool = e.batch ? [out.batches.get(e.batch)] : [...out.batches.values()].filter((b) => b.material === e.material && b.status === 'usable').sort((a, b) => String(a.at).localeCompare(String(b.at)));
      if (e.batch && !pool[0]) throw new Error(`No batch ${e.batch}.`);
      const avail = sum(pool.map((b) => b.left));
      if (cmp(avail, need) < 0) throw new RangeError(`Not enough in stock: ${fixed(need, 2)} asked, ${fixed(avail, 2)} left.`);
      for (const b of pool) {
        if (cmp(need, ZERO) === 0) break;
        const take = cmp(b.left, need) < 0 ? b.left : need;
        if (cmp(take, ZERO) === 0) continue;
        b.left = sub(b.left, take); need = sub(need, take);
        out.moves.push({ event: e.id, kind: 'withdrawal', batch: b.id, order: e.order ?? null, qty: take, cost: mul(take, b.price) });
      }
    } else {
      const b = out.batches.get(e.batch);
      if (!b) throw new Error(`No batch ${e.batch}.`);
      if (e.kind === 'adjustment' && !String(e.note ?? '').trim()) throw new Error('A stock adjustment needs a note saying why.');
      // remnant: usable cloth back into its batch; wastage: recorded (from stock only if it was damaged in storage);
      // adjustment: a counted correction, with its note
      if (e.kind === 'remnant' || e.kind === 'adjustment') b.left = add(b.left, qty);
      else if (e.fromStock) b.left = sub(b.left, qty);
      if (cmp(b.left, ZERO) < 0) throw new RangeError('Stock cannot go below zero.');
      if (cmp(b.left, b.bought) > 0) throw new RangeError('A batch cannot hold more than was bought.'); // a remnant is never new stock
      out.moves.push({ event: e.id, kind: e.kind, batch: b.id, order: e.order ?? null, qty, cost: mul(qty, b.price), reason: e.reason ?? '', note: e.note ?? '' });
    }
    out.applied.add(e.id);
  }
  return out;
}

/**
 * The stock from every recorded event, in order. Two devices offline can each use up the same cloth, and what is recorded is
 * never edited: such an event is applied as far as it goes and named in `problems` ([{ event, message }]) for a counted
 * correction. Reading the stock never fails.
 */
export function replay(events) {
  const rank = (e) => (e.kind === 'purchase' ? 0 : 1);
  let state = applyEvents([]);
  for (const e of [...events].sort((a, b) => String(a.at).localeCompare(String(b.at)) || rank(a) - rank(b))) {
    try { state = applyEvents([e], state); } catch (err) {
      const left = e.kind === 'withdrawal' ? sum([...state.batches.values()].filter((b) => (e.batch ? b.id === e.batch : b.material === e.material && b.status === 'usable')).map((b) => b.left)) : ZERO;
      if (cmp(left, ZERO) > 0 && cmp(left, R(e.qty)) < 0) state = applyEvents([{ ...e, qty: left }], state); // what there was
      state.problems.push({ event: e, message: err.message });
    }
  }
  return state;
}

/** Stock of one material across its batches (purchase units), and its value at each batch's own cost. */
export function stockOf(state, material) {
  const bs = [...state.batches.values()].filter((b) => b.material === material);
  return Object.freeze({ qty: sum(bs.map((b) => b.left)), value: sum(bs.map((b) => mul(b.left, b.price))), batches: bs.length });
}
/** Materials at or below their reorder level: [{ material, qty, reorder }]. */
export function lowStock(state, materials) {
  return materials.filter((m) => m.reorder != null && cmp(stockOf(state, m.id).qty, R(m.reorder)) <= 0).map((m) => ({ material: m.id, qty: stockOf(state, m.id).qty, reorder: R(m.reorder) }));
}
/** The whole inventory's value at batch cost (specific identification; FIFO for unnamed withdrawals). */
export const valuation = (state) => sum([...state.batches.values()].map((b) => mul(b.left, b.price)));
/** What one order used (`order`: as the moves name it): its withdrawals net of remnants, at the batches' own costs. */
export function orderCost(state, order) {
  const ms = state.moves.filter((m) => m.order === order);
  return sum(ms.map((m) => (m.kind === 'withdrawal' ? m.cost : m.kind === 'remnant' ? mul(m.cost, -1) : ZERO)));
}
