// Saved data (schema v2): measurement profiles and preferences. Pure functions, no DOM.
import { cleanLook } from './look.js';
import { cleanRules } from './grading.js';
import { DEFAULTS, FIELDS, cleanCurves, CURVE_DEFAULTS, CURVE_FIELDS, SEAMS } from './calc.js';

export const DATA_KEY = 'bodice.v2';
export const LEGACY_KEY = 'bodice.v1';
export const LEGACY_DONE_KEY = 'bodice.done.v1';
export const NAME_MAX = 40;
/** Profiles kept on a device. */
export const PROFILES_MAX = 1000;
export const MIN_IN = 1;
export const MAX_IN = 120;
export const SAMPLE_NAME = 'Size 8 (class sample)';
export const DEFAULT_PREFS = Object.freeze({ paper: 'letter', labels: true, grid: true, guides: true, installHint: true, seam: 0, lengths: false, forSale: false, advancedOpen: false, authApp: 'microsoft', lockAfter: 5, fabric: 45, layout: 'dressmaker' });
/** Fabric widths the Cut tab lays out on (inches), as js/cutting.js FABRIC_WIDTHS. */
export const FABRICS = Object.freeze([45, 54, 60]);
/** Minutes in the background before the notes (or a locked app) lock again; 0 = never. */
export const LOCK_AFTER = Object.freeze([1, 5, 15, 0]);
/** Authenticator apps the class-notes code setup gives steps for. */
export const AUTH_APPS = Object.freeze(['microsoft', 'google', 'passwords', 'other']);

export const validMeasurement = (v) => typeof v === 'number' && Number.isFinite(v) && v >= MIN_IN && v <= MAX_IN;

let seq = 0;
export const newId = () => `p${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Profile name: plain text, no control characters, trimmed, at most NAME_MAX characters. */
export function cleanName(s, fallback = 'Untitled') {
  // eslint-disable-next-line no-control-regex -- stripping control characters is the point
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return t || fallback;
}

/** Garment of a profile: 'skirt' or 'bodice' (anything else, e.g. an older profile without one). */
export const cleanGarment = (g) => (g === 'skirt' ? 'skirt' : 'bodice');

export function makeProfile(name, m = DEFAULTS, opts = {}) {
  const now = Date.now();
  return {
    id: newId(), name: cleanName(name), m: { ...DEFAULTS, ...m },
    den: opts.den === 16 ? 16 : 8, removeSecondDart: opts.removeSecondDart !== false, curves: cleanCurves(opts.curves),
    garment: cleanGarment(opts.garment),
    done: Array.isArray(opts.done) ? opts.done.map(String) : [], created: now, updated: now,
  };
}

/** "Ana" -> "Ana (2)" when a profile is already called "Ana". */
export function uniqueName(name, profiles) {
  const base = cleanName(name);
  const taken = new Set(profiles.map((p) => p.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const suffix = ` (${i})`;
    const cand = base.slice(0, NAME_MAX - suffix.length).trim() + suffix;
    if (!taken.has(cand.toLowerCase())) return cand;
  }
}

/** Measures a style adds (js/styles fields), kept with the profile when set. */
export const STYLE_KEYS = Object.freeze(['godetStart', 'floorLength', 'ballGore', 'serpentinaGore', 'riser', 'mermaidSpread', 'peplumLength', 'kneeLevel', 'kneeRound', 'blazerLength', 'sleeveLength', 'cuff', 'buttonLevel', 'lapelWidth',
  // story 10.8: pants, stretch and children's styles (the children's in cm)
  'waistKnee', 'waistHem', 'kneeCirc', 'hemCirc', 'firstHip', 'armhole', 'aahd', 'crotchLength', 'kWaist', 'kHip', 'kWaistHip', 'kLength', 'kFloor',
  'jBust', 'jWaist', 'jHip', 'jWaistHip', 'jFwl', 'jBwl', 'jBustDistance', 'jShoulder', 'jNeckline', 'jFrontChest', 'jBackChest',
  'pWaist', 'pHip', 'pRiser', 'pWaistHip', 'pWaistKnee', 'pWaistHem', 'pKnee', 'pHem', 'pEase', 'sArmhole', 'sPahd', 'sLength', 'sCuff', 'sDrop']);
/** A style id as stored (checked against the library when drafting): letters, digits and dashes, or ''. */
export const cleanStyle = (s) => (typeof s === 'string' && /^[a-z0-9-]{1,40}$/.test(s) ? s : '');
/** A client's fitting date (YYYY-MM-DD, or '') and notes (up to 1000 characters). */
export const cleanClient = (c) => ({
  fitting: typeof c?.fitting === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.fitting) && !Number.isNaN(Date.parse(c.fitting)) ? c.fitting : '',
  notes: typeof c?.notes === 'string' ? c.notes.slice(0, 1000) : '',
});
/** Days from `today` to fitting date `d` (both YYYY-MM-DD; whole days, negative when past), or null without a date. */
export const daysTo = (d, today) => (d ? Math.round((Date.parse(d) - Date.parse(today)) / 864e5) : null);
/** Clients in order: the next fitting first (soonest first), then the rest by name. */
export function clientOrder(profiles, today) {
  const next = (p) => { const n = daysTo(p.client?.fitting, today); return n != null && n >= 0 ? n : Infinity; };
  return [...profiles].sort((a, b) => next(a) - next(b) || a.name.localeCompare(b.name));
}
function cleanProfile(p, used) {
  if (!p || typeof p !== 'object') return null;
  const m = {};
  for (const [k] of FIELDS) m[k] = validMeasurement(p.m?.[k]) ? p.m[k] : DEFAULTS[k];
  for (const k of STYLE_KEYS) if (validMeasurement(p.m?.[k])) m[k] = p.m[k]; // a style's own measures, when set
  let id = typeof p.id === 'string' && /^[\w-]{1,40}$/.test(p.id) ? p.id : newId();
  if (used.has(id)) id = newId();
  used.add(id);
  const ts = (t) => (Number.isFinite(t) ? t : Date.now());
  return {
    id, name: cleanName(p.name), m, den: p.den === 16 ? 16 : 8, removeSecondDart: typeof p.removeSecondDart === 'boolean' ? p.removeSecondDart : true,
    curves: cleanCurves(p.curves), garment: cleanGarment(p.garment), style: cleanStyle(p.style), saleSize: typeof p.saleSize === 'string' ? p.saleSize.slice(0, 40) : '',
    done: Array.isArray(p.done) ? [...new Set(p.done.filter((d) => typeof d === 'string' && /^[a-z0-9:-]{1,48}$/i.test(d)))] : [], // a block's step ("7"), a skirt's ("skirt:3") or a style's ("a-line:4")
    ...(p.look ? { look: cleanLook(p.look) } : {}), // the 3D person (js/look.js), once customized
    ...(p.client ? { client: cleanClient(p.client) } : {}), // the dressmaker's: the next fitting and notes (1.39.0)
    ...(typeof p.spec?.materials === 'string' ? { spec: { materials: p.spec.materials.slice(0, 2000) } } : {}), // the designer's materials and notions (1.40.0)
    created: ts(p.created), updated: ts(p.updated),
  };
}

export function defaultData() {
  const p = makeProfile(SAMPLE_NAME);
  return { v: 2, current: p.id, profiles: [p], prefs: { ...DEFAULT_PREFS } };
}

/** Any stored value -> valid v2 data. Bad fields fall back one by one; nothing throws. */
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.profiles)) return defaultData();
  const used = new Set();
  const profiles = raw.profiles.map((p) => cleanProfile(p, used)).filter(Boolean).slice(0, PROFILES_MAX);
  if (!profiles.length) return defaultData();
  const current = profiles.some((p) => p.id === raw.current) ? raw.current : profiles[0].id;
  const r = raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : {};
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);
  const prefs = {
    paper: r.paper === 'a4' ? 'a4' : 'letter',
    labels: bool(r.labels, true), grid: bool(r.grid, true), guides: bool(r.guides, true), installHint: bool(r.installHint, true),
    seam: SEAMS.includes(r.seam) ? r.seam : 0,
    lengths: bool(r.lengths, false),
    forSale: bool(r.forSale, false),
    advancedOpen: bool(r.advancedOpen, false),
    authApp: AUTH_APPS.includes(r.authApp) ? r.authApp : 'microsoft',
    lockAfter: LOCK_AFTER.includes(r.lockAfter) ? r.lockAfter : 5,
    fabric: FABRICS.includes(r.fabric) ? r.fabric : 45,
    layout: ['designer', 'studio'].includes(r.layout) ? r.layout : 'dressmaker', // the Dressmaker | Designer | Studio switch (1.40.0; Studio, story 11.0)
    ...(r.gradeRules ? { gradeRules: cleanRules(r.gradeRules) } : {}), // the designer's grade rules, once changed
  };
  return { v: 2, current, profiles, prefs };
}

/** v1.0 stored one measurement set and the checkmarks separately. */
export function migrateV1(v1, doneV1) {
  if (!v1 || typeof v1 !== 'object') return null;
  const m = {};
  let custom = false;
  for (const [k] of FIELDS) {
    m[k] = validMeasurement(v1.m?.[k]) ? v1.m[k] : DEFAULTS[k];
    if (m[k] !== DEFAULTS[k]) custom = true;
  }
  const p = makeProfile(custom ? 'My measurements' : SAMPLE_NAME, m, {
    den: v1.den, removeSecondDart: v1.removeSecondDart === true, done: Array.isArray(doneV1) ? doneV1 : [],
  });
  return sanitize({ v: 2, current: p.id, profiles: [p], prefs: { paper: v1.paper } });
}

// ---------- share links ----------
const num = (v) => String(Math.round(v * 10000) / 10000);

export function encodeShare(p) {
  const q = new URLSearchParams({ share: '1', name: p.name });
  for (const [k] of FIELDS) q.set(k, num(p.m[k]));
  q.set('den', String(p.den));
  q.set('dart', p.removeSecondDart ? '1' : '0');
  if (cleanGarment(p.garment) === 'skirt') q.set('g', 'skirt');
  if (cleanStyle(p.style)) q.set('s', cleanStyle(p.style));
  for (const k of STYLE_KEYS) if (validMeasurement(p.m[k])) q.set(k, num(p.m[k]));
  const cv = cleanCurves(p.curves);
  for (const [k] of CURVE_FIELDS) if (cv[k] !== CURVE_DEFAULTS[k]) q.set(`c_${k}`, num(cv[k]));
  return q.toString();
}

/** Query string -> { ok, profile } (not yet saved) or { ok: false, error }; null when it is not a share link. */
export function decodeShare(search) {
  const q = new URLSearchParams(search);
  if (q.get('share') !== '1') return null;
  const m = {};
  const bad = [];
  for (const [k, label] of FIELDS) {
    const s = q.get(k);
    if (s == null && k === 'skirtLength') { m[k] = DEFAULTS[k]; continue; } // links made before the skirt
    const v = s != null && /^\d{1,3}(\.\d{1,6})?$/.test(s) ? Number(s) : NaN;
    if (validMeasurement(v)) m[k] = v; else bad.push(label);
  }
  if (bad.length) return { ok: false, error: `This share link is incomplete or damaged (${bad.join(', ')}).` };
  for (const k of STYLE_KEYS) { const v = Number(q.get(k) ?? NaN); if (/^\d{1,3}(\.\d{1,6})?$/.test(q.get(k) ?? '') && validMeasurement(v)) m[k] = v; }
  return {
    ok: true,
    profile: { name: cleanName(q.get('name'), 'Shared measurements'), m, den: q.get('den') === '16' ? 16 : 8, removeSecondDart: q.get('dart') !== '0', garment: cleanGarment(q.get('g')), style: cleanStyle(q.get('s')),
      curves: cleanCurves(Object.fromEntries(CURVE_FIELDS.map(([k]) => [k, Number(q.get(`c_${k}`) ?? NaN)]))) },
  };
}
