// Garment costing (story 11.0 §1I–J, rules 1–14): material lines at their actual cost, labor at editable rates, and
// three separate pricing methods compared side by side. Everything exact (money.js); nothing here changes its inputs.
import { R, add, sub, mul, div, sum, cmp, pct, ZERO } from './money.js';
import { inPurchaseUnits } from './units.js';

/** The notes' proposed hourly rates (₱), editable per business and per garment. */
export const DEFAULT_RATES = Object.freeze([
  ['design', 'Design development', 350], ['pattern', 'Pattern drafting', 300], ['draping', 'Draping', 350],
  ['toile', 'Toile/mock-up', 250], ['cutting', 'Cutting and preparation', 200], ['construction', 'Garment construction', 250],
  ['corsetry', 'Corsetry and structural work', 350], ['embellishment', 'Hand embellishment', 350],
  ['fitting', 'Fitting and adjustments', 250], ['finishing', 'Finishing and pressing', 200],
].map(([id, name, rate]) => Object.freeze({ id, name, rate: R(rate) })));
/** The initial settings: material markup 15%, overhead 10% of labor, profit 25% of production cost, ×2.5 and ×3. */
export const DEFAULTS = Object.freeze({ materialMarkup: '15', overhead: '10', profit: '25', multipliers: Object.freeze(['2.5', '3']), overheadOnMultiplier: false });

const needNote = (o) => { if (o && !String(o.note ?? '').trim()) throw new Error('An override needs a note saying why.'); };
const positive = (x, what) => { if (cmp(x, ZERO) < 0) throw new RangeError(`${what} cannot be negative.`); return x; };

/**
 * One material line: the actual cost of the quantity used, from the batch's price per purchase unit (or `costOf(units)`: from
 * several batches, inventory.js costFrom).
 * `whole`: charged as whole purchase units (a zipper bought and used whole, ₱60). `override`: { qty?, cost?, note }.
 */
export function materialLine({ price, costOf = (units) => mul(price, units), unit: pu, qty, qtyUnit, whole = false, override = null, markup = DEFAULTS.materialMarkup }) {
  needNote(override);
  const used = positive(R(override?.qty ?? qty), 'A quantity');
  let units = inPurchaseUnits(pu, used, qtyUnit);
  if (whole) { const c = units.n / units.d + (units.n % units.d ? 1n : 0n); units = R(c > 0n ? c : 1n); } // whole units, at least one
  const cost = override?.cost != null ? positive(R(override.cost), 'A cost') : costOf(units);
  const markupAmount = mul(cost, pct(markup));
  return Object.freeze({ cost, markup: markupAmount, selling: add(cost, markupAmount), units, note: override?.note ?? '' });
}

/** Labor lines { hours, rate } (hours may be partial): total hours and cost. */
export function laborTotal(lines) {
  const hours = sum(lines.map((l) => positive(R(l.hours), 'Hours'))), cost = sum(lines.map((l) => mul(R(l.hours), R(l.rate))));
  return Object.freeze({ hours, cost });
}

/**
 * The three pricing methods, side by side, each with its breakdown.
 * Inputs: material cost (actual), labor cost, other direct costs; settings (DEFAULTS); `markup`: the material markup as an
 * amount, when each material has its own. The material markup is applied once; multipliers apply to labor only; no
 * cost-plus profit (or overhead, unless configured) on a multiplier price.
 */
export function priceMethods({ material, labor, other = 0, settings = DEFAULTS, markup = null }) {
  const mCost = R(material), lab = R(labor), oth = R(other), s = { ...DEFAULTS, ...settings };
  const mMarkup = markup == null ? mul(mCost, pct(s.materialMarkup)) : R(markup), msv = add(mCost, mMarkup), overhead = mul(lab, pct(s.overhead));
  const production = sum([msv, lab, overhead, oth]), profit = mul(production, pct(s.profit)), costPlus = add(production, profit);
  const totalCost = sum([mCost, lab, overhead, oth]); // what it actually costs: no markups
  const view = (price) => Object.freeze({ price, profit: sub(price, totalCost), margin: cmp(price, ZERO) ? div(sub(price, totalCost), price) : ZERO, markupOnCost: cmp(totalCost, ZERO) ? div(sub(price, totalCost), totalCost) : ZERO });
  const methods = [Object.freeze({ id: 'cost-plus', name: 'Cost-plus', ...view(costPlus), breakdown: Object.freeze({ material: mCost, materialMarkup: mMarkup, materialSelling: msv, labor: lab, overhead, other: oth, production, profitMarkup: profit }) })];
  for (const m of s.multipliers) {
    const laborPart = mul(lab, R(m)), price = sum([msv, laborPart, oth, s.overheadOnMultiplier ? overhead : ZERO]);
    methods.push(Object.freeze({ id: `x${m}`, name: `${m}× labor`, ...view(price), breakdown: Object.freeze({ materialSelling: msv, labor: lab, multiplier: R(m), laborPart, other: oth, overhead: s.overheadOnMultiplier ? overhead : ZERO }) }));
  }
  return Object.freeze(methods);
}

/**
 * A garment's whole costing: `lines` as materialLine() takes them (each with its own markup, or the settings'), `labor`
 * [{ hours, rate }], other direct costs. Returns { lines (each with its cost), material, markup, labor, other, methods }.
 */
export function costSheet({ lines, labor, other = 0, settings = DEFAULTS }) {
  const ls = lines.map((l) => ({ ...l, percent: l.markup ?? settings.materialMarkup, ...materialLine({ ...l, markup: l.markup ?? settings.materialMarkup }) }));
  const material = sum(ls.map((l) => l.cost)), markup = sum(ls.map((l) => l.markup)), lab = laborTotal(labor);
  return Object.freeze({ lines: Object.freeze(ls), material, markup, labor: lab, other: R(other), methods: priceMethods({ material, labor: lab.cost, other, markup, settings }) });
}
/** How a method's price is made up, line by line: [{ text, amount, total? }]. */
export function breakdownOf(m, settings = DEFAULTS) {
  const b = m.breakdown, extra = (text, amount) => (cmp(amount, ZERO) > 0 ? [{ text, amount }] : []);
  if (m.id === 'cost-plus') return [{ text: 'Materials, at cost', amount: b.material }, { text: 'Material markup', amount: b.materialMarkup }, { text: 'Labor', amount: b.labor }, { text: `Overhead (${settings.overhead}% of labor)`, amount: b.overhead },
    ...extra('Other costs', b.other), { text: 'Production cost', amount: b.production, total: true }, { text: `Profit (${settings.profit}% of production cost)`, amount: b.profitMarkup }, { text: 'Price', amount: m.price, total: true }];
  return [{ text: 'Materials, with their markup', amount: b.materialSelling }, { text: `Labor × ${m.id.slice(1)}`, amount: b.laborPart }, ...extra('Other costs', b.other), ...extra(`Overhead (${settings.overhead}% of labor)`, b.overhead), { text: 'Price', amount: m.price, total: true }];
}
