// A client's draft, as the devices of one organization share it (story 11.9; spec studio-atelier): what the Dressmaker and the
// Designer keep in a profile besides the name, the measurements and the next fitting, which js/studio/people.js keeps the same
// too. Nothing of a face is in it (constitution VI): not its numbers, not its expression; and of a person whose face was
// fitted, not the hair and the colours either, because those were read from the photo. Pure: no store, no screen.
import { CURVE_DEFAULTS, cleanCurves } from './calc.js';
import { DEFAULT_LOOK, cleanLook } from './look.js';
import { cleanClient, cleanDone, cleanGarment, cleanMaterials, cleanSaleSize, cleanStyle } from './profiles.js';

/** Whether a face was fitted to this person, or changed by hand. */
const fitted = (p) => Object.keys(p.look?.face ?? {}).length > 0 || Object.keys(p.look?.shape ?? {}).length > 0;
/** One part of the 3D person's look. `own`: it may come from a photo. Undefined: it is not shared. */
const look = (k, own = true) => ({ start: DEFAULT_LOOK[k], get: (p) => (own && fitted(p) ? undefined : p.look?.[k] ?? DEFAULT_LOOK[k]), put: (p, v) => { if (!own || !fitted(p)) p.look = cleanLook({ ...p.look, [k]: v }); } });
/** What is shared, by its name in the shared record: what a new draft begins with, what a profile has, and into a profile. What comes in is cleaned as a stored profile is. */
const PARTS = Object.freeze({
  garment: { start: 'bodice', get: (p) => p.garment, put: (p, v) => { p.garment = cleanGarment(v); } },
  style: { start: '', get: (p) => p.style ?? '', put: (p, v) => { p.style = cleanStyle(v); } },
  den: { start: 8, get: (p) => p.den, put: (p, v) => { p.den = v === 16 ? 16 : 8; } },
  oneDart: { start: true, get: (p) => p.removeSecondDart !== false, put: (p, v) => { p.removeSecondDart = v !== false; } },
  curves: { start: { ...CURVE_DEFAULTS }, get: (p) => cleanCurves(p.curves), put: (p, v) => { p.curves = cleanCurves(v); } },
  saleSize: { start: '', get: (p) => p.saleSize ?? '', put: (p, v) => { p.saleSize = cleanSaleSize(v); } },
  steps: { start: [], get: (p) => [...(p.done ?? [])].sort(), put: (p, v) => { p.done = cleanDone(v); } },
  notes: { start: '', get: (p) => p.client?.notes ?? '', put: (p, v) => { p.client = cleanClient({ ...p.client, notes: v }); } },
  materials: { start: '', get: (p) => p.spec?.materials ?? '', put: (p, v) => { p.spec = { ...p.spec, materials: cleanMaterials(v) }; } },
  sex: look('sex', false), fabric: look('fabric', false), hair: look('hair'), hairColor: look('hairColor'), skin: look('skin'), eyes: look('eyes'),
});
export const DRAFT_KEYS = Object.freeze(Object.keys(PARTS));
/** A profile that nobody drafted anything in. */
export const BLANK = Object.freeze({ garment: 'bodice', den: 8 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What profile `p` shares: { garment, style, … }, without what is not for others. */
export const draftOf = (p) => Object.fromEntries(DRAFT_KEYS.map((k) => [k, PARTS[k].get(p)]).filter(([, v]) => v !== undefined));
/** Put `values` of a shared draft into profile `p`. */
export function putDraft(p, values) { for (const [k, v] of Object.entries(values)) if (Object.hasOwn(PARTS, k)) PARTS[k].put(p, v); }

/** Steps ticked off on two sides: what either did since both had `was`. */
const ticked = (mine, theirs, was) => { const m = new Set(mine), t = new Set(theirs), w = new Set(was); return [...new Set([...m, ...t])].filter((x) => (w.has(x) ? m.has(x) && t.has(x) : true)).sort(); };
/**
 * A profile and its client's shared draft brought together. `was`: what each had when they last agreed, { mine, theirs }; none at
 * the first meeting: then what is shared already stays, and the profile adds what nobody has said yet. Returns { here: what
 * goes into the profile, there: what goes into the shared draft, was: what each has after that }.
 */
export function meet(p, shared, was = null) {
  const own = draftOf(p), here = {}, there = {}, now = { mine: {}, theirs: {} };
  for (const k of DRAFT_KEYS) {
    const { start } = PARTS[k], mine = own[k], theirs = shared?.[k] ?? start, before = { mine: was?.mine?.[k] ?? start, theirs: was?.theirs?.[k] ?? start };
    let end = mine; // what both have from now on
    if (mine === undefined) end = theirs; // not shared: theirs stays theirs
    else if (k === 'steps') end = ticked(mine, theirs, was ? before.mine : []);
    else if (!same(mine, theirs)) end = !same(mine, before.mine) && (was || same(theirs, start)) ? mine : theirs;
    if (mine !== undefined && !same(end, mine)) here[k] = end;
    if (!same(end, theirs)) there[k] = end;
    if (mine !== undefined) now.mine[k] = end;
    now.theirs[k] = end;
  }
  return { here, there, was: now };
}
