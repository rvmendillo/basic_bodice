// Units for materials (story 11.0 §1E–F): what a material is bought in and what a garment uses, converted exactly.
// Fabric width is an attribute of the material, never a quantity consumed (a 60" width is not 60" of length).
import { R, mul, div, cmp, short, ZERO } from './money.js';

/** Base units per dimension, and each unit's size in its base, exact (1 in = 2.54 cm: 1 cm = 50/127 in). */
export const UNITS = Object.freeze({
  in: Object.freeze({ dim: 'length', base: R(1), name: 'inch' }),
  yd: Object.freeze({ dim: 'length', base: R(36), name: 'yard' }),
  cm: Object.freeze({ dim: 'length', base: div(50, 127), name: 'centimetre' }),
  m: Object.freeze({ dim: 'length', base: div(5000, 127), name: 'metre' }),
  g: Object.freeze({ dim: 'mass', base: R(1), name: 'gram' }),
  kg: Object.freeze({ dim: 'mass', base: R(1000), name: 'kilogram' }),
  piece: Object.freeze({ dim: 'count', base: R(1), name: 'piece' }),
  spool: Object.freeze({ dim: 'count', base: R(1), name: 'spool' }),
});

const PLURAL = Object.freeze({ in: 'in', yd: 'yd', cm: 'cm', m: 'm', g: 'g', kg: 'kg', piece: 'pieces', spool: 'spools' });
const unit = (u) => { const x = UNITS[u]; if (!x) throw new RangeError(`Not a unit: ${u}`); return x; };
/** How many `to` are in one `from` (both of one dimension). */
export function factor(from, to) {
  const a = unit(from), b = unit(to);
  if (a.dim !== b.dim) throw new RangeError(`A ${a.name} cannot be counted in ${b.name}s.`);
  return div(a.base, b.base);
}
/** `qty` of `from` in `to`. */
export const convert = (qty, from, to) => mul(qty, factor(from, to));

/**
 * A material's purchase unit: a quantity of a unit (1 yard; 100 g; 1 piece of 24"), and its consumption unit.
 * `size` (optional) is a piece's own length for partial use (a 24" zipper used for 20").
 */
export function purchaseUnit({ qty = 1, unit: u, size = null, sizeUnit = 'in' }) {
  const q = R(qty);
  if (cmp(q, ZERO) <= 0) throw new RangeError('A purchase quantity must be more than zero.');
  unit(u);
  return Object.freeze({ qty: q, unit: u, size: size == null ? null : R(size), sizeUnit });
}
/**
 * How many purchase units a consumption is: 45 in of a 1 yd unit = 45/36; 15 g of a 100 g unit = 15/100;
 * 20 in of a 24" piece = 20/24 (partial use).
 */
export function inPurchaseUnits(pu, qty, u) {
  if (pu.size && UNITS[u]?.dim !== UNITS[pu.unit].dim) return div(convert(qty, u, pu.sizeUnit), pu.size); // part of a piece
  return div(convert(qty, u, pu.unit), pu.qty);
}
/** A material's purchase unit from its record. */
export const unitOf = (m) => purchaseUnit({ qty: m.unitQty || '1', unit: m.unit, size: m.size || null });
/** How much of a material something is, as people say it: `units` purchase units of 100 g are "250 g". */
export const amountOf = (m, units) => { const n = mul(units, m.unitQty || '1'), one = cmp(n, 1) === 0; return `${short(n)} ${one ? m.unit : PLURAL[m.unit] ?? m.unit}`; };
/** What a quantity of a material can be typed in: [[unit, name]], what it is used in first; a piece with a length also by that. */
export function unitsFor(m) {
  const dims = new Set([UNITS[m.unit].dim, ...(m.size ? ['length'] : [])]), use = m.useUnit || (m.unit === 'yd' ? 'in' : m.unit);
  const all = Object.entries(UNITS).filter(([, x]) => dims.has(x.dim) && (x.dim !== 'count' || x === UNITS[m.unit])).map(([k, x]) => [k, x.name]);
  return [...all.filter(([k]) => k === use), ...all.filter(([k]) => k !== use)];
}
