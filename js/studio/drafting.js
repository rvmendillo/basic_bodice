// What is measured in the Dressmaker, in the Studio's terms (story 11.5; spec studio-atelier). The drafting has thirteen
// measurements of its own for the blocks, in inches, and those a style adds (a children's style in centimetres); a profile has
// others besides (js/measures.js). The Studio keeps them all in dated sets: the same measurement of the body is one, whatever
// each side calls it, and any other of the drafting's has its own name, so that none is taken for one that only sounds alike. A
// length that a style is made to (a sleeve's, a hem's, to the floor) is no measurement of the body, and a child's are a
// child's. Pure: no store, no screen.
import { FIELDS } from '../calc.js';
import { CATALOG } from '../styles/catalog.js';
import { cleanName, validMeasurement } from '../profiles.js';
import { BODY_KEYS, IN_BODY, MEASURES, OWN } from '../measures.js';
import { amount, fixed, fromJSON, mul, toJSON } from './money.js';

/** The same measurement of the body on both sides: the drafting's key → the Studio's. */
const SAME = Object.freeze(Object.fromEntries(MEASURES.flatMap(([k, , , drafted = []]) => drafted.map((d) => [d, k]))));
/** The blocks' other measurements: [[key, name]], in the order the drafting asks for them. */
export const BLOCK = Object.freeze(FIELDS.filter(([k]) => !SAME[k]));
const blocks = new Set(FIELDS.map(([k]) => k)), styles = new Map(); // what a style adds: key → { name, cm, starts: what it begins with }
for (const s of CATALOG) for (const [k, label, start] of s.fields ?? []) {
  const x = styles.get(k) ?? { name: label.replace(/ \(cm\)$/, ''), cm: s.units === 'cm', starts: [] };
  x.starts.push(start); styles.set(k, x);
}
/** Every measurement of the drafting that a profile can have, by the drafting's keys. */
export const KEYS = Object.freeze([...blocks, ...styles.keys()]);
const STYLE = 'draft:';
/** The key a measurement has in a Studio set: the Studio's, the drafting's own, or "draft:cuff" for one that a style adds. */
export const keyIn = (k) => (k.startsWith(IN_BODY) ? k.slice(IN_BODY.length) : SAME[k] ?? (blocks.has(k) ? k : `${STYLE}${k}`));
/** All that profile `p` has, under one key each: { bust: 36, 'body:neck': 14 }; null for one that was taken out, and for what is not typed since a reset to the sample. */
export function allOf(p) {
  const all = {};
  for (const k of KEYS) if (p.cleared && !p.taken?.includes(k)) all[k] = null; else if (Number.isFinite(p.m?.[k])) all[k] = p.m[k];
  for (const [k, v] of Object.entries(p.body ?? {})) all[IN_BODY + k] = v;
  return all;
}
/** And back: { m, body }, as a profile has them. */
export const parted = (all) => { const out = { m: {}, body: {} }; for (const [k, v] of Object.entries(all)) if (k.startsWith(IN_BODY)) out.body[k.slice(IN_BODY.length)] = v; else out.m[k] = v; return out; };
/** The name of a drafting measurement by its key in a set, or null for one that is the Studio's own. */
export const draftName = (key) => (key.startsWith(STYLE) ? styles.get(key.slice(STYLE.length))?.name : BLOCK.find(([k]) => k === key)?.[1]) ?? null;

const unitOf = (k) => (styles.get(k)?.cm ? 'cm' : 'in'), CM = { n: 127n, d: 50n }, IN = { n: 50n, d: 127n }; // 1 in = 127/50 cm, exactly
const turned = (x, from, to) => (from === to ? x : mul(x, to === 'cm' ? CM : IN));
const byTime = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.created).localeCompare(String(b.created));
const DRAFT = KEYS.map((k) => [k, keyIn(k)]);
/** The others of a set, [[as allOf() names it, its key in the set]]: one of a person's own by its name as a profile writes it. */
const others = (set) => Object.keys(set.values).filter((k) => BODY_KEYS.has(k) || k.startsWith(OWN)).map((k) => [IN_BODY + (k.startsWith(OWN) ? OWN + cleanName(k.slice(OWN.length)) : k), k]);
/** A client's measurements now, each from the newest dated set that says something of it: as allOf() has them, in the drafting's own units (the others in inches). */
export function currentOf(sets) {
  const all = {};
  for (const set of [...sets].sort(byTime)) for (const [k, key] of [...DRAFT, ...others(set)]) {
    const typed = set.values[key];
    if (typed === null) all[k] = null; // taken out that day
    if (!typed) continue;
    const v = Number(fixed(turned(fromJSON(typed), set.unit ?? 'in', unitOf(k)), 6));
    if (validMeasurement(v)) all[k] = v;
  }
  return all;
}
/** Measurements (as allOf() has them) as a dated set keeps them: { unit, values }; in centimetres when all are. Where two are one in the Studio, the one in `changed` counts. One that was taken out is said once, in the set of that day. */
export function asSet(m, changed = []) {
  const all = Object.entries(m).filter(([k, v]) => v !== null || changed.includes(k)).sort(([a], [b]) => changed.includes(a) - changed.includes(b)), unit = all.length && all.every(([k]) => unitOf(k) === 'cm') ? 'cm' : 'in';
  return { unit, values: Object.fromEntries(all.map(([k, v]) => [keyIn(k), v === null ? null : toJSON(turned(amount(String(v), k), unitOf(k), unit))])) };
}
export const near = (a, b) => (a ?? null) === (b ?? null) || Math.abs(a - b) < 1e-4; // NaN with one missing: not near
/** Whether `v` is only what the drafting begins with (`defaults`, or a style's own example): nobody measured it. */
export const isStart = (k, v, defaults) => near(v, defaults[k]) || !!styles.get(k)?.starts.some((s) => near(v, s));
