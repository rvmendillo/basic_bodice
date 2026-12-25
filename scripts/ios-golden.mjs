// Golden files for the native iOS engine (ios/BodiceKit): the web engines' output for several sizes,
// both patterns, bodice and skirt. The Swift tests must match these to 1e-9".
// Usage: node scripts/ios-golden.mjs [outDir]   (default ios/BodiceKit/Tests/BodiceKitTests/Golden)
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DEFAULTS, compute, fmt, parseInches, roundTo } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { pieceOutlines, offsetOutline } from '../js/draw.js';
import { toDXF } from '../js/dxf.js';
import { draftStyle, STYLES } from '../js/styles/draft.js';
import { cleanName, uniqueName, cleanClient, daysTo, clientOrder, encodeShare, decodeShare, STYLE_KEYS } from '../js/profiles.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const GOLDEN_DIR = join(ROOT, 'ios/BodiceKit/Tests/BodiceKitTests/Golden');

/** Five sizes around the class notes' size 8 (DEFAULTS), inches. */
export const SIZES = {
  4: { bust: 31.5, waist: 24, hip: 33.5, frontWaistLength: 12.5, backWaistLength: 13.75, neckline: 14.5, bustPoint: 9, bustDistance: 6.5, shoulderLength: 4.5, frontChest: 12, backChest: 13, waistHipLevel: 8, skirtLength: 21 },
  6: { bust: 33.5, waist: 26, hip: 35.5, frontWaistLength: 12.75, backWaistLength: 14, neckline: 15, bustPoint: 9.25, bustDistance: 6.75, shoulderLength: 4.625, frontChest: 12.5, backChest: 13.5, waistHipLevel: 8.25, skirtLength: 21.5 },
  8: { ...DEFAULTS },
  12: { bust: 39.375, waist: 31.75, hip: 41.125, frontWaistLength: 13.625, backWaistLength: 14.875, neckline: 16.25, bustPoint: 10.125, bustDistance: 7.5, shoulderLength: 5, frontChest: 14, backChest: 15, waistHipLevel: 8.75, skirtLength: 23 },
  16: { bust: 44, waist: 37, hip: 46.5, frontWaistLength: 14.125, backWaistLength: 15.25, neckline: 17.125, bustPoint: 10.75, bustDistance: 8.25, shoulderLength: 5.25, frontChest: 15.25, backChest: 16.25, waistHipLevel: 9, skirtLength: 24 },
};

const P = (q) => (q ? [q.x, q.y] : null);
const ptsOf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, P(v)]));
const stepsOf = (steps) => steps.map((s) => ({ n: s.n, title: s.title, text: s.text,
  lines: s.lines.map((l) => ({ label: l.label, formula: l.formula, value: l.value ?? null, display: l.display, extra: l.extra ?? null })) }));
const lowerOf = (d) => (d ? { l: P(d.l), r: P(d.r), tip: P(d.tip), intake: d.intake, len: d.len } : null);
const dartOf = (d) => (d ? { l: P(d.l), r: P(d.r), apex: P(d.apex), x: d.x ?? null, base: P(d.base), lower: lowerOf(d.lower) } : null);
const uslOf = (u) => ({ top: P(u.top), guide: P(u.guide), arm: { corner: P(u.arm.corner), mark: P(u.arm.mark), used: u.arm.used } });
const outlinesOf = (c) => pieceOutlines(c).map((o) => ({ pts: o.pts.map(P), sa: o.sa, cut: c.seam ? offsetOutline(o).map(P) : null }));
const numbers = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number'));

/** Every case: size × pattern; seam and fraction denominator vary so each option is covered. */
export function goldenCases() {
  const out = [];
  Object.keys(SIZES).forEach((size, i) => {
    for (const pattern of [1, 2]) out.push({ size, opt: { pattern, den: i % 2 ? 16 : 8, seam: pattern === 2 ? 0.625 : (i % 2 ? 0.5 : 0) } });
  });
  return out;
}

export function bodiceGolden() {
  return goldenCases().map(({ size, opt }) => {
    const m = SIZES[size], c = compute(m, opt);
    return {
      size, input: m, opt,
      pts: ptsOf(c.pts),
      darts: { back: dartOf(c.darts.back), front1: dartOf(c.darts.front1), front2: dartOf(c.darts.front2) },
      stages: {
        backDart3: dartOf(c.stages.backDart3), front1_4a: dartOf(c.stages.front1_4a), front2_4b: dartOf(c.stages.front2_4b),
        front1_17: dartOf(c.stages.front1_17), front2_17: dartOf(c.stages.front2_17), front1_R: dartOf(c.stages.front1_R),
        FSS0: P(c.stages.FSS0), frontUSL0: uslOf(c.stages.frontUSL0), frontUSL: uslOf(c.stages.frontUSL),
      },
      table: c.table, steps: stepsOf(c.steps),
      summary: { ...numbers(c.summary), dartRowLabel: c.summary.dartRow.label },
      width: c.width, top: c.top, bottom: c.bottom,
      outlines: outlinesOf(c),
      dxf: toDXF(c, { size }),
    };
  });
}

export function skirtGolden() {
  return goldenCases().map(({ size, opt }) => {
    const m = SIZES[size], c = computeSkirt(m, opt);
    const d = c.darts;
    return {
      size, input: m, opt,
      pts: ptsOf(c.pts),
      darts: { back: dartOf(d.back), back0: dartOf(d.back0), front1: dartOf(d.front1), front2: dartOf(d.front2), front1_0: dartOf(d.front1_0), front2_0: dartOf(d.front2_0) },
      band: c.band, table: c.table, steps: stepsOf(c.steps), summary: c.summary,
      width: c.width, top: c.top, bottom: c.bottom,
      outlines: outlinesOf(c),
      dxf: toDXF(c, { size, style: 'Basic Skirt Block' }),
    };
  });
}

/** Bad measurements: the error message each engine shows. */
export function errorGolden() {
  const cases = [
    ['bodice', { ...DEFAULTS, waist: 0 }],
    ['bodice', { ...DEFAULTS, shoulderLength: 0.5 }],
    ['bodice', { ...DEFAULTS, bust: -1 }],
    ['skirt', { ...DEFAULTS, waist: 0 }],
    ['skirt', { ...DEFAULTS, waistHipLevel: 22 }],
    ['skirt', { ...DEFAULTS, waistHipLevel: 23.5 }],
    ['skirt', { ...DEFAULTS, bustDistance: 20 }],
  ];
  return cases.map(([garment, input]) => {
    try { (garment === 'skirt' ? computeSkirt : compute)(input, {}); return { garment, input, error: null }; } catch (e) { return { garment, input, error: e.message }; }
  });
}

export const PARSE_INPUTS = ['35 4/8', '35-4/8', '35.5', '35,5', '35½', '4/8', '1/0', '35 1/0', '90 cm', '900 mm', '90,5 cm', '35.5 in', '35 4/8"', '35.5″', '35 inches', '12 inch.', ' 7 ', '', 'abc', '3/4/5', '10 ¾', '¼', '-3', '2 - 3/8', '1e3', '35.', '.5'];
export const FMT_VALUES = [0, 0.5, 35.5, 2.625, 7, -0.01, -1.375, 0.0625, 0.1875, 13.9999, 1 / 3, 99.96875, 6.78125, 0.03125];

export function fractionsGolden() {
  return {
    parse: PARSE_INPUTS.map((s) => { const v = parseInches(s); return { input: s, value: Number.isNaN(v) ? null : v }; }),
    fmt: FMT_VALUES.map((v) => ({ value: v, den8: fmt(v, 8), den16: fmt(v, 16), round8: roundTo(v, 8), round16: roundTo(v, 16) })),
  };
}

/** The styles in the native app so far (story 9.6, in slices); each at sizes 8 and 16, without and with seam allowance. */
export const NATIVE_STYLES = STYLES.filter((s) => !s.block).map((s) => s.id); // every style of the web: the native app has them all (9.6c)
/** A style's own measurements, and one it cannot draft (the error the native app must show too). */
const STYLE_EXTRAS = [['skirt-godet', { godetStart: 10 }], ['skirt-godet', { godetStart: 30 }], ['skirt-ball', { floorLength: 38, ballGore: 8 }],
  ['skirt-serpentina', { serpentinaGore: 4 }], ['skirt-mermaid', { mermaidSpread: 3 }], ['skirt-culottes', { riser: 11 }], ['skirt-culottes', { riser: 25 }],
  ['skirt-var-peplum', { peplumLength: 6 }], ['skirt-var-trumpet-knee', { kneeLevel: 20, kneeRound: 14 }], ['skirt-var-mermaid-knee', { kneeLevel: 38 }],
  ['skirt-trumpet', { skirtLength: 18 }], ['blazer-basic', { blazerLength: 24 }], ['blazer-basic', { blazerLength: 12 }], ['blazer-basic', { shoulderLength: 0.5 }],
  ['blazer-three-panel', { blazerLength: 28 }], ['sleeve-basic', { sleeveLength: 23, cuff: 9 }], ['sleeve-basic', { cuff: 30 }], ['sleeve-basic-fitted', { sleeveLength: 4 }],
  ['sleeve-tailored', { sleeveLength: 11.5 }], ['sleeve-blazer', { blazerLength: 25, sleeveLength: 24 }], ['collar-shawl', { buttonLevel: 12 }], ['collar-shawl', { buttonLevel: 40 }],
  ['collar-notch', { lapelWidth: 3, buttonLevel: 14 }], ['bodice-side-dart', { bust: 0 }]];
const pieceOf = (pc) => ({
  name: pc.name, pts: pc.pts.map(P), kinds: pc.kinds, cut: pc.cut, color: pc.color,
  darts: (pc.darts ?? []).map((d) => ({ l: P(d.l), apex: P(d.apex), r: P(d.r) })), notches: (pc.notches ?? []).map(P),
  lines: (pc.lines ?? []).map((l) => l.map(P)), sa: pc.sa ?? [], area: pc.area ?? 0,
});
/** One style per family whose DXF is compared (size 8, with seam allowance). */
const DXF_STYLES = ['skirt-godet', 'skirt-pleat-half-knife', 'skirt-circle-full', 'bodice-princess-armhole', 'blazer-three-panel', 'sleeve-tailored', 'collar-notch'];
export function stylesGolden(ids = NATIVE_STYLES) {
  const cases = [];
  for (const id of ids) for (const size of [8, 16]) for (const seam of [0, 0.625]) cases.push({ id, size, input: SIZES[size], opt: { pattern: 1, den: 8, seam } });
  for (const [id, extra] of STYLE_EXTRAS) if (ids.includes(id)) cases.push({ id, size: 8, input: { ...SIZES[8], ...extra }, opt: { pattern: 1, den: 8, seam: 0 } });
  return cases.map(({ id, size, input, opt }) => {
    try {
      const r = draftStyle(id, input, opt);
      return { id, size, input, opt, error: null, pieces: r.pieces.map(pieceOf), steps: r.steps.map((st) => ({ n: st.n, title: st.title, text: st.text })),
        allowances: r.allowances, width: r.width, bottom: r.bottom, firstStyleStep: r.firstStyleStep,
        ...(opt.seam ? { outlines: outlinesOf(r) } : {}), ...(opt.seam && size === 8 && DXF_STYLES.includes(id) ? { dxf: toDXF(r, { size: '8', style: r.styleName }), styleName: r.styleName } : {}) };
    } catch (e) { return { id, size, input, opt, error: e.message }; }
  });
}

/** All golden files: name -> JSON text. */
/** The dressmaker's clients (js/profiles.js): names, fittings, the list's order and the share links. */
export function clientsGolden() {
  const today = '2026-12-24';
  const people = [['Mia', ''], ['ana', '2026-12-26'], ['Bea', '2026-12-24'], ['Zoe', '2026-12-01'], ['Carl', ''], ['Dan', '2027-01-02'], ['Bella', '']];
  const share = (p) => { const q = encodeShare(p); return { in: p, query: q, out: decodeShare(q).profile }; };
  const base = { name: 'Ana & Bea (½ size) ñ+%', m: { ...SIZES[8] }, den: 8, removeSecondDart: true, garment: 'bodice', style: '', curves: {} };
  const bad = encodeShare(base).replace(/&bust=[^&]*/, '&bust=355').replace(/&hip=[^&]*/, '');
  return {
    names: ['  Ana  ', 'a\u0007b\n c', '', 'x'.repeat(60), `${'y'.repeat(39)} z`].map((s) => [s, cleanName(s)]),
    unique: [['Ana', ['ana', 'Ana (2)']], ['New', ['Ana']], ['x'.repeat(40), ['x'.repeat(40)]]].map(([n, l]) => [n, l, uniqueName(n, l.map((name) => ({ name })))]),
    clients: ['2026-12-24', '2026-1-2', 'soon', ''].map((fitting) => [fitting, cleanClient({ fitting, notes: 'n'.repeat(1200) }).fitting]),
    days: ['2026-12-26', '2026-12-24', '2026-12-01', '2028-03-01', '2024-02-29', ''].map((d) => [d, daysTo(d, today)]),
    today, order: { people, names: clientOrder(people.map(([name, fitting]) => ({ name, client: { fitting } })), today).map((p) => p.name) },
    styleKeys: STYLE_KEYS,
    share: [share(base), share({ ...base, name: 'Skirt', m: { ...SIZES[12], floorLength: 40.5, cuff: 9 }, den: 16, removeSecondDart: false, garment: 'skirt', style: 'skirt-a-line-1', curves: { armBack: 1.5, hip: 0.6, neck: 5 } })],
    refused: { query: bad, error: decodeShare(bad).error },
  };
}

export function goldenFiles() {
  const j = (v) => JSON.stringify(v, null, 1) + '\n';
  return { 'bodice.json': j(bodiceGolden()), 'skirt.json': j(skirtGolden()), 'errors.json': j(errorGolden()), 'fractions.json': j(fractionsGolden()), 'styles.json': j(stylesGolden()), 'clients.json': j(clientsGolden()) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2] || GOLDEN_DIR;
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(goldenFiles())) writeFileSync(join(dir, name), text);
  console.log(`golden files written to ${dir}`);
}
