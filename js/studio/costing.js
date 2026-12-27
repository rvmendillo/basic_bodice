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
 * One material line: the actual cost of the quantity used, from the batch's price per purchase unit.
 * `whole`: charged as whole purchase units (a zipper bought and used whole, ₱60). `override`: { qty?, cost?, note }.
 */
export function materialLine({ price, unit: pu, qty, qtyUnit, whole = false, override = null, markup = DEFAULTS.materialMarkup }) {
  needNote(override);
  const used = positive(R(override?.qty ?? qty), 'A quantity');
  let units = inPurchaseUnits(pu, used, qtyUnit);
  if (whole) { const c = units.n / units.d + (units.n % units.d ? 1n : 0n); units = R(c > 0n ? c : 1n); } // whole units, at least one
  const cost = override?.cost != null ? positive(R(override.cost), 'A cost') : mul(price, units);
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
 * Inputs: material cost (actual), labor cost, other direct costs; settings (DEFAULTS). The material markup is applied
 * once; multipliers apply to labor only; no cost-plus profit (or overhead, unless configured) on a multiplier price.
 */
export function priceMethods({ material, labor, other = 0, settings = DEFAULTS }) {
  const mCost = R(material), lab = R(labor), oth = R(other), s = { ...DEFAULTS, ...settings };
  const mMarkup = mul(mCost, pct(s.materialMarkup)), msv = add(mCost, mMarkup), overhead = mul(lab, pct(s.overhead));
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
