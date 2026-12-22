// The designer's Spec tab (1.40.0): sizes graded from one block. The class notes draft one size (8) and give no grade
// rules, so the rules are the designer's own: the defaults are a common misses' grade per size step, to be changed to a
// house's rules. Each graded size is then drafted again from its own measurements, by the notes' steps.
import { FIELDS } from './calc.js';

export const SIZES = Object.freeze([2, 4, 6, 8, 10, 12, 14, 16, 18]);
/** Inches added per size step (one size up: 8 to 10) to each measurement. */
export const DEFAULT_RULES = Object.freeze({
  bust: 2, waist: 2, hip: 2, frontWaistLength: 0.25, backWaistLength: 0.25, neckline: 0.375, bustPoint: 0.25, bustDistance: 0.25,
  shoulderLength: 0.125, frontChest: 0.5, backChest: 0.5, waistHipLevel: 0.125, skirtLength: 0.25,
});
const KEYS = FIELDS.map(([k]) => k);

/** Grade rules as kept: each measurement's step in eighths, 0 to 4 inches; anything else its default. */
export function cleanRules(r) {
  const out = {};
  for (const k of KEYS) {
    const v = Number(r?.[k]);
    out[k] = Number.isFinite(v) && v >= 0 && v <= 4 ? Math.round(v * 8) / 8 : DEFAULT_RULES[k];
  }
  return out;
}

/**
 * The measurements `m` (of size `base`) graded to each of `sizes`: [{ size, m, steps }], each measurement moved by its
 * rule for every size step (two size numbers) up or down, to the nearest eighth; measures the rules do not name (a
 * style's own lengths) stay as they are. A size whose measurements would fall to 1" or under is left out.
 */
export function grade(m, base, rules = DEFAULT_RULES, sizes = SIZES) {
  const r = cleanRules(rules);
  return sizes.map((size) => {
    const steps = (size - base) / 2, g = { ...m };
    for (const k of KEYS) if (typeof m[k] === 'number') g[k] = Math.round((m[k] + steps * r[k]) * 8) / 8;
    return { size, m: g, steps };
  }).filter((x) => KEYS.every((k) => typeof x.m[k] !== 'number' || x.m[k] > 1));
}

/** The size a profile stands for: a number in its sale size or its name ("Size 8 (class sample)"), else 8. */
export function baseSize(...texts) {
  for (const t of texts) { const n = /\b(\d{1,2})\b/.exec(String(t ?? ''))?.[1]; if (n && SIZES.includes(Number(n))) return Number(n); }
  return 8;
}
