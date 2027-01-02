// The atelier's own settings (story 11.2; spec studio-costing): labor activities with their hourly rates, the pricing
// percentages and multipliers, each material's markup, and payment methods. Kept as finance records; what was never changed
// is the source's default. A record of a default has a fixed id, so two devices that change it change one record.
import { R, cmp, fromJSON, toJSON, ZERO } from './money.js';
import { DEFAULT_RATES, DEFAULTS } from './costing.js';

const rateId = (id) => (DEFAULT_RATES.some((r) => r.id === id) ? `rate-${id}` : id);
/** The labor activities as they are now: [{ id, name, rate, archived, gone }], the source's ten first. Ones put away, and ones that were deleted (`deleted`), are in the list too: hours logged with them keep their name. */
export function ratesOf(records, deleted = []) {
  const by = new Map(records.map((r) => [r.id, r])), one = (id, r, d, gone = false) => Object.freeze({ id, name: r?.name ?? d.name, rate: r?.rate ? fromJSON(r.rate) : d.rate, archived: !!r?.archived, gone }), own = { name: 'Labor', rate: ZERO };
  return Object.freeze([...DEFAULT_RATES.map((d) => one(d.id, by.get(rateId(d.id)), d)), ...records.filter((r) => !isDefault(r.id)).map((r) => one(r.id, r, own)), ...deleted.map((r) => one(r.id, r, own, true))]);
}
/** Whether record `id` is that of one of the source's ten activities: those are put away, not deleted. */
const isDefault = (id) => DEFAULT_RATES.some((d) => rateId(d.id) === id);
/** Keep an activity's name and rate (`id` null: a new one). Hours already logged keep the rate they were logged at. */
export async function saveRate(st, id, { name, rate }) {
  if (!name) throw new Error('Name the activity.');
  if (cmp(rate, ZERO) <= 0) throw new Error('Type the rate for an hour.');
  const fields = { name, rate: toJSON(rate) };
  return id ? st.save('rate', rateId(id), fields) : st.create('rate', fields);
}
/** Put an activity away, or bring it back. */
export async function showRate(st, r, on) {
  await st.save('rate', rateId(r.id), { name: r.name, rate: toJSON(r.rate) });
  return on ? st.restore(rateId(r.id)) : st.archive(rateId(r.id));
}

export const PRICING_ID = 'setting-costing';
const number = (s, what, { most = null, above = false } = {}) => {
  let r;
  try { r = R(String(s)); } catch { throw new Error(`${what}: type a number.`); }
  if (cmp(r, ZERO) < 0) throw new Error(`${what} cannot be negative.`);
  if (above && cmp(r, ZERO) === 0) throw new Error(`${what} must be more than zero.`);
  if (most != null && cmp(r, most) > 0) throw new Error(`${what}: at most ${most}.`);
  return String(s).trim().replace(/,/g, '');
};
/** The pricing settings now: { materialMarkup, overhead, profit, multipliers, overheadOnMultiplier }, as costing.js reads them. */
export function pricingOf(settings) {
  const s = settings.find((x) => x.id === PRICING_ID) ?? {};
  return Object.freeze(Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, s[k] ?? DEFAULTS[k]])));
}
/** Pricing settings as typed, checked: percentages of 0 to 1000, one to six multipliers. */
export function readPricing({ materialMarkup, overhead, profit, multipliers, overheadOnMultiplier }) {
  const list = String(multipliers).split(/[\s,;]+/).filter(Boolean).map((m) => number(m.replace(/[x×]$/i, ''), 'A multiplier', { most: 100, above: true }));
  if (!list.length || list.length > 6 || new Set(list).size !== list.length) throw new Error('Type one to six different multipliers (for example 2.5, 3).');
  return { materialMarkup: number(materialMarkup, 'The material markup', { most: 1000 }), overhead: number(overhead, 'Overhead', { most: 1000 }), profit: number(profit, 'Profit', { most: 1000 }), multipliers: list, overheadOnMultiplier: !!overheadOnMultiplier };
}

/** What a material is charged at: { markup, price (typed, for one not bought yet) }. The markup was in the material itself before 1.55; it is pricing, so it is kept with the money. */
export const materialPricing = (m, rec) => ({ markup: rec?.markup ?? m?.markup ?? null, price: rec?.price ? fromJSON(rec.price) : null });
/** Keep a material's markup and expected price; the old place is emptied. */
export async function saveMaterialPricing(st, m, { markup, price }) {
  await st.save('setting', `mat-${m.id}`, { kind: 'material', material: m.id, markup: markup === '' ? null : number(markup, 'The markup', { most: 1000 }), price: price && cmp(price, ZERO) > 0 ? toJSON(price) : null });
  if (m.markup != null) await st.update(m.id, { markup: null });
}

/** The payment methods (§3A): [[id, name]]: the source's four, the owner's own, and Other. */
export const METHODS = Object.freeze([['cash', 'Cash'], ['bank', 'Bank transfer'], ['gcash', 'GCash'], ['maya', 'Maya']]);
const OTHER = Object.freeze(['other', 'Other']);
export const methodsOf = (settings) => [...METHODS, ...settings.filter((s) => s.kind === 'method').map((s) => [s.id, s.name]), OTHER];
export const methodName = (methods, id) => methods.find(([k]) => k === id)?.[1] ?? { account: 'On account', owner: 'Owned already' }[id] ?? 'Other';
/** Add a payment method; refused when there is one of that name. */
export async function addMethod(st, methods, name) {
  if (!name) throw new Error('Name the payment method.');
  if (methods.some(([, n]) => n.toLowerCase() === name.toLowerCase())) throw new Error(`${name} is in the list already.`);
  return st.create('setting', { kind: 'method', name });
}

/** The expense categories (§3D): [[id, name]]. */
export const EXPENSES = Object.freeze([['rent', 'Rent'], ['electricity', 'Electricity'], ['water', 'Water'], ['internet', 'Internet'], ['transportation', 'Transportation'], ['packaging', 'Packaging'], ['maintenance', 'Machine maintenance'], ['equipment', 'Equipment'], ['marketing', 'Marketing'], ['supplies', 'Office supplies'], ['wages', 'Wages'], ['other', 'Other']]);
export const categoryName = (id) => EXPENSES.find(([k]) => k === id)?.[1] ?? 'Other';
