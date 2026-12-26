// Story 10.8: every new style (pants, bustier, stretch, kids, the variations) drafts at Size 8 and at small and large
// sizes, passes every geometry check with and without allowances, and exports (DXF, CAD pieces, step drawings).
import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLES } from '../js/styles/index.js';
import { draftStyle } from '../js/styles/draft.js';
import { toDXF, dxfPieces } from '../js/dxf.js';
import { checkPattern, cadPieces, styleNames } from '../js/geometry.js';
import { buildOps } from '../js/draw.js';
import { DEFAULTS } from '../js/calc.js';

const M = { ...DEFAULTS };
const SMALL = { ...M, bust: 30, waist: 23, hip: 32, frontWaistLength: 12, backWaistLength: 13.5, neckline: 13.5, bustPoint: 8.5, bustDistance: 6.5, shoulderLength: 4.25, frontChest: 11.5, backChest: 12.5, waistHipLevel: 7.5 };
const BIG = { ...M, bust: 48, waist: 42, hip: 52, frontWaistLength: 15.5, backWaistLength: 16, neckline: 18, bustPoint: 11.5, bustDistance: 9, shoulderLength: 5.25, frontChest: 16, backChest: 17, waistHipLevel: 9 };
const NEW = STYLES.filter((s) => ['pants', 'bustier', 'stretch', 'kids', 'neckline'].includes(s.family) || s.fromNotes === false);

for (const s of NEW) {
  test(`${s.family} · ${s.name}: geometry checks at 3 sizes, with and without allowances, and exports`, () => {
    for (const m of [M, SMALL, BIG]) {
      for (const seam of [0, 0.5]) {
        const c = draftStyle(s.id, m, { seam });
        const failed = checkPattern(c).filter((x) => !x.ok);
        assert.deepEqual(failed.map((x) => `${x.label}: ${x.detail}`), [], `${s.id} ${m.bust} seam ${seam}`);
        const band = c.garment === 'skirt' ? ['Waist band'] : []; // pants keep the skirt block's waist band (the notes' basic waistband)
        assert.deepEqual(styleNames(c), [...c.pieces.map((p) => p.name), ...band]);
        assert.equal(cadPieces(c).length, c.pieces.length + band.length);
        assert.equal(dxfPieces(c).length, c.pieces.length + band.length);
        assert.match(toDXF(c, { size: '8', style: s.name }), /Piece Name: /);
        assert.ok(buildOps(c, { lengths: true }).length > 3);
        for (const st of c.steps) assert.ok(Array.isArray(buildOps(c, { upto: st.n })), `${s.id} step ${st.n}`);
      }
    }
  });
}
