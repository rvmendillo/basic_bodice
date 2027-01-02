// Studio reports and growth (story 11.0 §1J actual costing, §2 reports, Phase 4 4A–4D): figures derived from the
// records, never stored, so they cannot drift. Money stays exact (money.js). Pure functions: tested without a page.
import { R, sub, mul, sum, cmp, pct, round, ZERO } from './money.js';
import { orderCost } from './inventory.js';
import { laborTotal } from './costing.js';

const month = (iso) => String(iso ?? '').slice(0, 7);
const by = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); m.set(k, [...(m.get(k) ?? []), x]); } return m; };

/**
 * The actual cost of an order: materials withdrawn for it (moves with its id, net of remnants, at each batch's cost), the
 * labor logged, overhead (a percentage of that labor) and its own expenses (`extras`: amounts), against the price agreed.
 * { material, labor, hours, overhead, extra, total, price, profit, margin (or null), estimate?, diff? }.
 */
export function actualCost({ order, state, labor = [], overhead = '0', extras = [], estimate = null }) {
  const material = orderCost(state, order.id), lab = laborTotal(labor.map((l) => ({ hours: R(l.hours), rate: R(l.rate) })));
  const over = mul(lab.cost, pct(overhead)), extra = sum(extras.map(R)), total = sum([material, lab.cost, over, extra]), price = R(order.price), profit = sub(price, total);
  const out = { material, labor: lab.cost, hours: lab.hours, overhead: over, extra, total, price, profit, margin: cmp(price, ZERO) > 0 ? mul(profit, { n: price.d, d: price.n }) : null };
  if (estimate != null) { out.estimate = R(estimate); out.diff = sub(total, out.estimate); }
  return Object.freeze(out);
}

/** Sales (orders made), money in (payments) and expenses by month: [{ month, sales, received, expenses, net }], oldest first. */
export function monthly({ orders = [], payments = [], expenses = [] }) {
  const months = [...new Set([...orders.map((o) => month(o.date)), ...payments.map((p) => month(p.date)), ...expenses.map((e) => month(e.date))])].filter(Boolean).sort();
  return months.map((m) => {
    const sales = sum(orders.filter((o) => month(o.date) === m).map((o) => R(o.price))), received = sum(payments.filter((p) => month(p.date) === m).map((p) => R(p.amount)));
    const spent = sum(expenses.filter((e) => month(e.date) === m).map((e) => R(e.amount)));
    return Object.freeze({ month: m, sales, received, expenses: spent, net: sub(received, spent) });
  });
}

/** The garments most ordered: [{ name, count, sales }], most first. */
export function bestSellers(orders) {
  return [...by(orders, (o) => String(o.garment || 'Custom garment').trim().toLowerCase())].map(([, os]) => ({ name: os[0].garment || 'Custom garment', count: os.length, sales: sum(os.map((o) => R(o.price))) }))
    .sort((a, b) => b.count - a.count || cmp(b.sales, a.sales));
}

/** The materials most used (withdrawn net of remnants, in purchase units): [{ material, name, qty, cost }], most first. */
export function mostUsed(state, materials) {
  const out = [];
  for (const m of materials) {
    const bs = new Set([...state.batches.values()].filter((b) => b.material === m.id).map((b) => b.id));
    const ms = state.moves.filter((x) => bs.has(x.batch));
    const qty = sub(sum(ms.filter((x) => x.kind === 'withdrawal').map((x) => x.qty)), sum(ms.filter((x) => x.kind === 'remnant').map((x) => x.qty)));
    const cost = sub(sum(ms.filter((x) => x.kind === 'withdrawal').map((x) => x.cost)), sum(ms.filter((x) => x.kind === 'remnant').map((x) => x.cost)));
    if (cmp(qty, ZERO) > 0) out.push({ material: m.id, name: m.name, qty, cost });
  }
  return out.sort((a, b) => cmp(b.qty, a.qty));
}

/** Clients who came back: { clients (with an order), repeat (2+ orders), rate (0–1 as a fraction, or null) }. */
export function repeatRate(orders) {
  const counts = [...by(orders, (o) => o.client).values()].map((x) => x.length);
  return Object.freeze({ clients: counts.length, repeat: counts.filter((n) => n > 1).length, rate: counts.length ? { n: BigInt(counts.filter((n) => n > 1).length), d: BigInt(counts.length) } : null });
}

/** Production: orders by stage, delivered, and the average days from order to delivery (whole days, or null). */
export function production(orders, stages) {
  const byStage = stages.map((s) => ({ stage: s, count: orders.filter((o) => o.stage === s).length }));
  const done = orders.filter((o) => o.deliveredAt && o.date), days = done.map((o) => Math.round((Date.parse(o.deliveredAt) - Date.parse(o.date)) / 864e5));
  return Object.freeze({ byStage, active: orders.filter((o) => o.stage !== stages.at(-1)).length, delivered: orders.filter((o) => o.stage === stages.at(-1)).length,
    avgDays: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null });
}

/**
 * Suppliers side by side (4B): for each, its purchases, what was spent, the last purchase, and its latest price for
 * each material; with the owner's notes on quality and reliability. [{ id?, name, purchases, spent, last, prices, rating, notes }].
 */
export function supplierComparison({ purchases, materials, suppliers = [] }) {
  const names = new Set([...suppliers.map((s) => s.name), ...purchases.map((p) => p.supplier).filter(Boolean)]);
  return [...names].map((name) => {
    const s = suppliers.find((x) => x.name === name) ?? {}, ps = purchases.filter((p) => p.supplier === name).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const prices = materials.map((m) => { const last = ps.filter((p) => p.material === m.id).at(-1); return last ? { id: m.id, material: m.name, price: R(last.price), unit: m.unit, at: last.at } : null; }).filter(Boolean);
    return { id: s.id ?? null, name, purchases: ps.length, spent: sum(ps.map((p) => R(p.total))), last: ps.at(-1)?.at ?? null, prices, rating: s.rating ?? null, notes: s.notes ?? '', contact: s.contact ?? '' };
  }).sort((a, b) => cmp(b.spent, a.spent) || a.name.localeCompare(b.name));
}

/** A client's history (4C): their orders, designs and measurement sets, with what they spent and important dates. */
export function clientHistory(client, { orders = [], designs = [], measurements = [] }) {
  const os = orders.filter((o) => o.client === client.id);
  return Object.freeze({ orders: os, designs: designs.filter((d) => d.client === client.id), measurements: measurements.filter((m) => m.client === client.id),
    spent: sum(os.map((o) => R(o.price))), repeat: os.length > 1, dates: client.dates ?? '', colours: client.colours ?? '' });
}

/** Inquiries and campaigns (4D): how many inquiries each campaign brought, and how many became clients. */
export function campaignResults(campaigns, inquiries) {
  return campaigns.map((c) => { const is = inquiries.filter((i) => i.campaign === c.id); return { id: c.id, name: c.name, inquiries: is.length, won: is.filter((i) => i.status === 'won').length }; });
}

/** Rows to CSV (RFC 4180 quoting); exact amounts as decimals with two places. */
export function csv(rows) {
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // never a formula in the accountant's spreadsheet
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
const nonzero = (x) => x != null && R(x).n !== 0n;
/** The journal for an accountant: date, entry, account, debit, credit, memo. */
export function journalCsv(entries, chart) {
  const two = (x) => { const r = R(x), neg = r.n < 0n, c = (neg ? -r.n : r.n) * 100n, q = c / r.d, rem = c % r.d, v = rem * 2n >= r.d ? q + 1n : q; return `${neg ? '-' : ''}${v / 100n}.${String(v % 100n).padStart(2, '0')}`; };
  return csv([['date', 'entry', 'account', 'account name', 'debit', 'credit', 'memo'],
    ...entries.flatMap((e) => e.lines.map((l) => [e.date, e.id, l.account, chart[l.account]?.name ?? '', nonzero(l.debit) ? two(l.debit) : '', nonzero(l.credit) ? two(l.credit) : '', e.memo]))]);
}

/** Profitability by garment type (§2F, report 9): each type's orders, sales, actual cost and profit. `costOf(order)`: its actualCost(). */
export function profitability(orders, costOf) {
  return [...by(orders, (o) => String(o.garment || 'Custom garment').trim().toLowerCase())].map(([, os]) => {
    const costs = os.map(costOf);
    const sales = sum(costs.map((c) => c.price)), cost = sum(costs.map((c) => c.total));
    return { name: os[0].garment || 'Custom garment', orders: os.length, sales, cost, profit: sub(sales, cost) };
  }).sort((a, b) => cmp(b.profit, a.profit));
}
/** Payables (§3C, report 7): each supplier bill with what was paid, the balance and its status on `today`; in whole centavos. */
export function payables(bills, pays, today) {
  return bills.map((b) => {
    const paid = sum(pays.filter((p) => p.bill === b.id).map((p) => round(p.amount))), owed = round(b.owed), balance = sub(owed, paid);
    const status = cmp(balance, ZERO) <= 0 ? 'paid' : b.due && b.due < today ? 'overdue' : cmp(paid, ZERO) > 0 ? 'partial' : 'unpaid';
    return { id: b.id, supplier: b.supplier, ref: b.ref ?? '', due: b.due ?? '', owed, paid, balance, status };
  });
}
/** How long something has been owed, by the days since it was due: [[key, name]] (QuickBooks' A/R and A/P aging). */
export const AGES = Object.freeze([['now', 'Not due yet'], ['30', '1 to 30 days'], ['60', '31 to 60 days'], ['90', '61 to 90 days'], ['more', 'More than 90 days']]);
/** Which of these something due on `due` ('' for no day) is in on `day`. */
export function ageOf(due, day) {
  const n = due && due < day ? Math.round((Date.parse(day) - Date.parse(due)) / 864e5) : 0;
  return n === 0 ? 'now' : n <= 30 ? '30' : n <= 60 ? '60' : n <= 90 ? '90' : 'more';
}
/** What is open, by whom and since when: `rows` [{ who (their id, or a name), name, due, balance }] → { by: [{ who, name, ages, total }] (the most first), ages, total }. */
export function aging(rows, day) {
  const sums = (list) => Object.fromEntries(AGES.map(([k]) => [k, sum(list.filter((r) => ageOf(r.due, day) === k).map((r) => r.balance))]));
  return { by: [...by(rows, (r) => r.who)].map(([who, list]) => ({ who, name: list[0].name, ages: sums(list), total: sum(list.map((r) => r.balance)) })).sort((a, b) => cmp(b.total, a.total) || a.name.localeCompare(b.name)), ages: sums(rows), total: sum(rows.map((r) => r.balance)) };
}
/** Expenses by category (report 5), largest first. */
export function expensesBy(expenses) {
  return [...by(expenses, (e) => e.category || 'other')].map(([category, es]) => ({ category, amount: sum(es.map((e) => R(e.amount))) })).sort((a, b) => cmp(b.amount, a.amount));
}
