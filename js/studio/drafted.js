// A client's draft in the Dressmaker, as the Studio uses it (story 11.5; spec studio-atelier): which garment it is, how far it
// is drafted, its drawing, and the fabric its pieces need at a width, laid out as the Cut tab does. Worked out when it is
// asked for, and kept nowhere. Nothing here draws a screen.
import { compute } from '../calc.js';
import { computeSkirt } from '../skirt.js';
import { smallDrawing } from '../draw.js';
import { cuttingList, layOut, yardage, eighths } from '../cutting.js';
import { loadStyles, styleOr } from '../styles/index.js';
import { stepKey } from '../profiles.js';
import { stopped } from '../ondemand.js';
import { UNITS } from './units.js';
import { amount, fixed } from './money.js';

const WIDE = 30; // inches: what is narrower is a ribbon, a tape or an elastic, not the garment's fabric
/** What a garment of style `s` is called on a costing: "Godet skirt"; one from a plain block only what it is. */
const called = (s) => (s.block ? (s.family === 'skirt' ? 'Skirt' : 'Bodice') : s.name.replace(/^Style \d+: /, 'Bodice, '));

/**
 * The draft of profile `p` (js/profiles.js, with `seam`, the Cut tab's allowance): { style (its name), garment (what to call
 * it), done, steps, drawing (an SVG), why, need }. One that cannot be drafted has no drawing and no `need`, and says `why`.
 * need(width): the fabric for it, folded, `width` inches wide: { yards, metres, wide (the pieces wider than that) }.
 */
export async function draftedFrom(p) {
  const s = styleOr(p.style, p.garment), o = { den: p.den, removeSecondDart: p.removeSecondDart, curves: p.curves, seam: p.seam ?? 0 }, out = { style: s.name, garment: called(s), done: 0, steps: 0, drawing: '', why: '', need: null };
  let c, list = null;
  try { c = s.block ? (s.family === 'skirt' ? computeSkirt(p.m, o) : compute(p.m, o)) : (await loadStyles()).draftStyle(s.id, p.m, o); } catch (e) { return { ...out, why: `It cannot be drafted now: ${stopped(e)}` }; }
  return { ...out, steps: c.steps.length, done: c.steps.filter((x) => p.done.includes(stepKey(p, x.n))).length, drawing: smallDrawing(c),
    need: (width) => { const { length, placed } = layOut(list ??= cuttingList(c), width); return { ...yardage(length), wide: placed.filter((x) => !x.fits).map((x) => x.name) }; } };
}

/** How much of material `m` the draft needs, in the unit it is sold by: { qty, unit, wide }, or null for what is no fabric of a known width. */
export function needOf(draft, m) {
  if (!draft?.need || !m?.width || UNITS[m.unit].dim !== 'length') return null;
  const width = Number(fixed(amount(m.width), 3));
  if (width < WIDE) return null;
  const { yards, metres, wide } = draft.need(width), metric = ['m', 'cm'].includes(m.unit);
  return { qty: metric ? metres.toFixed(1) : eighths(yards), unit: metric ? 'm' : 'yd', wide };
}
/** The materials typed on the Designer's spec sheet, one by one. */
export const sheetLines = (p) => (p.spec?.materials ?? '').split(/[\n;]+/).map((x) => x.replace(/^[\s•*-]+/, '').trim()).filter(Boolean);
