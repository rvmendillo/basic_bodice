// The style library's drafting code: every garment the app drafts, by family. Loaded on first use through
// js/styles/index.js (which holds the picker's list). A block (the basic bodice, the basic skirt) is drafted
// by js/calc.js or js/skirt.js; a style starts from its block and is made by the moves in js/styles/ops.js. A drafted
// style is the block's result (so its steps, table and waist band stay) plus `style` and its laid-out `pieces`.
import { computeSkirt } from '../skirt.js';
import { compute } from '../calc.js';
import { BODICE_STYLES } from './bodice.js';
import { computeBlazer, BLAZER_STYLES } from './blazer.js';
import { SLEEVE_STYLES } from './sleeves.js';
import { COLLAR_STYLES } from './collars.js';
import { SKIRT_STYLES, draftSkirtStyle } from './skirts.js';
import { SKIRT_STYLES_2 } from './skirts2.js';
import { PANTS_STYLES } from './pants.js';
import { BUSTIER_STYLES } from './bustier.js';
import { STRETCH_STYLES } from './stretch.js';
import { KIDS_STYLES } from './kids.js';
import { VARIATION_STYLES } from './variations.js';
import { styleMeasures } from './skirts.js';
import { shift, bounds } from './ops.js';

export const STYLES = Object.freeze([
  { id: 'bodice-basic', family: 'bodice', name: 'Basic bodice block', fromNotes: true, block: true },
  { id: 'skirt-basic', family: 'skirt', name: 'Basic skirt block', fromNotes: true, block: true },
  ...SKIRT_STYLES.map((s) => ({ ...s, family: 'skirt' })),
  ...SKIRT_STYLES_2.map((s) => ({ ...s, family: 'skirt' })),
  ...BODICE_STYLES.map((s) => ({ ...s, family: 'bodice' })),
  ...BLAZER_STYLES.map((s) => ({ ...s, family: 'blazer' })),
  ...SLEEVE_STYLES.map((s) => ({ ...s, family: 'sleeve' })),
  ...COLLAR_STYLES.map((s) => ({ ...s, family: 'collar' })),
  ...PANTS_STYLES.map((s) => ({ ...s, family: 'pants' })),
  ...BUSTIER_STYLES.map((s) => ({ ...s, family: 'bustier' })),
  ...STRETCH_STYLES.map((s) => ({ ...s, family: 'stretch' })),
  ...KIDS_STYLES.map((s) => ({ ...s, family: 'kids' })),
  ...VARIATION_STYLES, // not from the class notes (fromNotes: false)
]);
export const styleById = (id) => STYLES.find((s) => s.id === id) ?? null;
const PIECE_GAP = 2;
/** Lay pieces out in a row below `top`, left to right, `PIECE_GAP` apart, tops aligned. */
export function layOut(pieces, top) {
  let x = 0;
  return pieces.map((pc) => {
    const b = bounds([pc.pts]);
    const dx = x - b.minX, dy = top - b.maxY, mv = (q) => ({ x: q.x + dx, y: q.y + dy });
    const pts = shift(pc.pts, dx, dy);
    x += b.maxX - b.minX + PIECE_GAP;
    return { ...pc, pts, darts: (pc.darts ?? []).map((d) => ({ l: mv(d.l), apex: mv(d.apex), r: mv(d.r) })), notches: (pc.notches ?? []).map(mv), lines: (pc.lines ?? []).map(([a, c]) => [mv(a), mv(c)]) };
  });
}

/** Draft a style that is not a block: the block's result, the style's steps after the block's, and its pieces. */
export function draftStyle(id, m, opt = {}) {
  const s = styleById(id);
  if (!s || s.block) throw new Error(`Not a style: ${id}`);
  let r, base;
  if (s.family === 'skirt' || s.family === 'pants') { // pants take the skirt's measurements (story 10.8)
    r = draftSkirtStyle(id, m, opt, [...SKIRT_STYLES, ...SKIRT_STYLES_2, ...PANTS_STYLES]);
    base = computeSkirt(styleMeasures(s, m), { ...opt, pattern: 1 });
  } else { // the bodice block (Pattern 2: one front dart) or the blazer block, measured by the style
    base = s.blazer ? computeBlazer(m, opt) : compute(m, { ...opt, pattern: 2 });
    r = s.make(base, m);
  }
  const top = base.bottom - 3; // below the block (and a skirt block's waist band)
  const pieces = layOut(r.pieces, top);
  const b = bounds(pieces.map((p) => p.pts));
  const styleSteps = r.steps.map((st) => ({ ...st, lines: st.lines ?? [], style: true }));
  return {
    ...base, style: id, styleName: s.name, fromNotes: s.fromNotes, pieces, allowances: r.allowances,
    steps: [...base.steps.filter((x) => x.n !== 'C'), ...styleSteps, ...base.steps.filter((x) => x.n === 'C')], // cutting last
    firstStyleStep: styleSteps[0].n,
    width: Math.max(base.width, b.maxX), bottom: Math.min(base.bottom, b.minY - 1),
  };
}
