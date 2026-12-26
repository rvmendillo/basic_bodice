// Neckline and sleeve variations not from the class notes (story 10.8): marked so, and drafted on the blocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VARIATION_STYLES, NECKLINES, SLEEVES } from '../js/styles/variations.js';
import { draftStyle } from '../js/styles/draft.js';
import { compute, DEFAULTS } from '../js/calc.js';

test('every variation is marked not from the class notes and drafts', () => {
  assert.equal(VARIATION_STYLES.length, Object.keys(NECKLINES).length + Object.keys(SLEEVES).length);
  for (const s of VARIATION_STYLES) {
    assert.equal(s.fromNotes, false);
    const c = draftStyle(s.id, DEFAULTS, { seam: true });
    assert.equal(c.fromNotes, false);
    assert.ok(c.steps.some((x) => /Not from class notes/.test(x.text)));
  }
});
test('necklines lower CF by their depth; sleeves are cut to their length', () => {
  // on the block's own coordinates (before the pieces are laid out, which lines up their tops)
  const c = compute(DEFAULTS, { pattern: 2 }), raw = (id) => VARIATION_STYLES.find((s) => s.id === id).make(c, DEFAULTS);
  const cfTop = (id) => { const f = raw(id).pieces[1].pts; return Math.max(...f.filter((q) => Math.abs(q.x - c.pts.FWL.x) < 1e-6).map((q) => q.y)); };
  assert.ok(Math.abs(cfTop('neck-v') - (c.pts.FWL.y - NECKLINES.v.depth)) < 1e-6 && Math.abs(cfTop('neck-scoop') - (c.pts.FWL.y - NECKLINES.scoop.depth)) < 1e-6);
  assert.ok(c.pts.FWL.y - cfTop('neck-boat') > 0.4);
  const len = (id) => { const p = draftStyle(id, DEFAULTS, {}).pieces[0].pts; return Math.max(...p.map((q) => q.y)) - Math.min(...p.map((q) => q.y)); };
  assert.ok(len('sleeve-cap') < len('sleeve-puff') && len('sleeve-puff') < len('sleeve-bell'));
  assert.ok(draftStyle('neck-keyhole', DEFAULTS, {}).pieces[1].lines.length > 10);
});
