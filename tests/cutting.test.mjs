// The dressmaker's Cut tab: the cutting list, the pieces on folded fabric, the yardage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { dxfPieces } from '../js/dxf.js';
import { cuttingList, layOut, yardage, eighths, FABRIC_WIDTHS, EXTRA } from '../js/cutting.js';
import { CATALOG } from '../js/styles/catalog.js';
import { draftStyle } from '../js/styles/draft.js';

const overlap = (a, b) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;

test('cutting list: the export\'s pieces, how many, on the fold, their size; an on-fold piece with its fold on the left', () => {
  const c = compute({ ...DEFAULTS }, { seam: 0.625 }), list = cuttingList(c), dxf = dxfPieces(c);
  assert.deepEqual(list.map((p) => [p.name, p.qty, p.fold]), dxf.map((p) => [p.name, p.qty, !!p.fold]));
  assert.deepEqual(list.map((p) => [p.name, p.qty, p.fold]), [['Bodice back', 2, false], ['Bodice front', 1, true]]);
  for (const p of list) {
    assert.ok(p.w > 5 && p.h > 10, `${p.name} ${p.w} × ${p.h}`);
    assert.ok(p.pts.every((q) => q.x >= -1e-9 && q.x <= p.w + 1e-9 && q.y >= -1e-9 && q.y <= p.h + 1e-9));
  }
  const front = list.find((p) => p.fold), fold = dxf.find((p) => p.fold).fold, xs = dxf.find((p) => p.fold).cut.map((q) => q.x);
  const atLeft = (fold[0].x + fold[1].x) / 2 - Math.min(...xs) <= front.w / 2;
  const onFold = front.pts.filter((q) => q.x < 1e-6).length;
  assert.ok(onFold >= 2, `the fold edge at x = 0 (${atLeft ? 'as drafted' : 'turned over'})`);
  const skirt = cuttingList(computeSkirt({ ...DEFAULTS }, { seam: 0.5 })), band = skirt.find((p) => p.name === 'Waist band');
  assert.ok(band.h > 3 * band.w, `the band's length along the grain: ${band.w} × ${band.h}`);
  assert.ok(layOut(skirt, 45).placed.every((p) => p.fits), 'the skirt, its band too, fits 45" fabric folded');
});

test('lay out: on folded fabric, nothing overlaps, on-fold pieces against the fold, inside the width; longer on narrower fabric', () => {
  const list = [...cuttingList(computeSkirt({ ...DEFAULTS }, { seam: 0.5 })), ...cuttingList(compute({ ...DEFAULTS }, { seam: 0.625 }))];
  let last = Infinity;
  for (const width of FABRIC_WIDTHS) {
    const { length, placed } = layOut(list, width);
    assert.equal(placed.length, list.length);
    for (const p of placed) {
      if (p.fold) assert.equal(p.x, 0, `${p.name} against the fold`);
      if (p.fits) assert.ok(p.x + p.w <= width / 2 + 1e-9, `${p.name} inside ${width}"`);
    }
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) assert.ok(!overlap(placed[i], placed[j]), `${placed[i].name} and ${placed[j].name}`);
    assert.ok(length >= Math.max(...placed.map((p) => p.y + p.h)) - 1e-9);
    assert.ok(length <= last + 1e-9, `${width}": ${length}`);
    last = length;
  }
});

test('lay out: a piece wider than the folded fabric is placed after the rest and flagged', () => {
  const r = layOut([{ name: 'Wide', qty: 1, fold: false, w: 30, h: 10, pts: [] }, { name: 'Small', qty: 2, fold: false, w: 5, h: 5, pts: [] }], 45);
  const wide = r.placed.find((p) => p.name === 'Wide'), small = r.placed.find((p) => p.name === 'Small');
  assert.equal(wide.fits, false); assert.equal(small.fits, true);
  assert.equal(wide.y, 5.5, 'after the small one and its gap');
  assert.equal(r.length, 15.5);
  assert.deepEqual(layOut([], 45), { length: 0, placed: [] });
  // two on-fold pieces stack along the fold; a third piece fills beside them
  const two = layOut([{ name: 'A', fold: true, w: 8, h: 20, pts: [] }, { name: 'B', fold: true, w: 6, h: 10, pts: [] }, { name: 'C', fold: false, w: 10, h: 25, pts: [] }], 45);
  const at = Object.fromEntries(two.placed.map((p) => [p.name, p]));
  assert.deepEqual([at.A.x, at.A.y, at.B.x, at.B.y], [0, 0, 0, 20.5]);
  assert.equal(at.C.y, 0); assert.ok(at.C.x >= 8.5);
});

test('every style, small and large: nothing overlaps, and a wider fabric never needs more length than a narrower one', () => {
  for (const s of CATALOG.filter((x) => !x.block)) for (const big of [0, 6]) {
    const m = { ...DEFAULTS, ...Object.fromEntries((s.fields ?? []).map(([k, , start]) => [k, start])) };
    for (const k of ['bust', 'waist', 'hip']) m[k] += big;
    const list = cuttingList(draftStyle(s.id, m, { seam: 0.625 }));
    let last = Infinity, wide = Infinity;
    for (const width of [45, 54, 58, 60]) {
      const { length, placed } = layOut(list, width), odd = placed.filter((p) => !p.fits).length, at = `${s.id} +${big} at ${width}"`;
      assert.ok(odd <= wide, at); if (odd === wide) assert.ok(length <= last + 1e-9, `${at}: ${length} after ${last}`);
      for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) assert.ok(!overlap(placed[i], placed[j]), `${at}: ${placed[i].name} and ${placed[j].name}`);
      for (const p of placed) assert.ok(!p.fold || p.x === 0, `${at}: ${p.name} against the fold`);
      last = length; wide = odd;
    }
  }
});

test('yardage: plus 10%, up to 1/8 yard, and metres; eighths written as a dressmaker would', () => {
  assert.equal(EXTRA, 0.1);
  assert.deepEqual(yardage(36 / 1.1), { yards: 1, metres: 1 });
  assert.deepEqual(yardage(40), { yards: 1.25, metres: 1.2 });
  assert.deepEqual(yardage(0), { yards: 0, metres: 0 });
  assert.deepEqual([1.625, 0.75, 2, 0.125, 0.5, 3.375].map(eighths), ['1 5/8', '3/4', '2', '1/8', '1/2', '3 3/8']);
});
