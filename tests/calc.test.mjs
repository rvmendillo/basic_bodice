import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, DEFAULTS, fmt, parseInches, roundTo } from '../js/calc.js';
import { buildOps, toSVG, boundsOf } from '../js/draw.js';
import { pdfFit, pdfTiled, pdfText } from '../js/pdf.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} != ${b}`);
const val = (c, n, label) => {
  const s = c.steps.find((x) => x.n === n);
  const l = s.lines.find((x) => x.label.startsWith(label));
  assert.ok(l, `step ${n} line ${label}`);
  return l;
};

test('fraction format and parse', () => {
  assert.equal(fmt(35.5), '35 4/8');
  assert.equal(fmt(14.25), '14 2/8');
  assert.equal(fmt(7), '7');
  assert.equal(fmt(0.375), '3/8');
  assert.equal(fmt(4.1875, 16), '4 3/16');
  assert.equal(fmt(4.75, 16), '4 6/8');
  assert.equal(parseInches('35 4/8'), 35.5);
  assert.equal(parseInches('35-4/8'), 35.5);
  assert.equal(parseInches('4 3/16'), 4.1875);
  assert.equal(parseInches('4/8'), 0.5);
  assert.equal(parseInches('35.5'), 35.5);
  assert.equal(parseInches('35½'), 35.5);
  assert.ok(Number.isNaN(parseInches('abc')));
  assert.ok(Number.isNaN(parseInches('3/0')));
  assert.equal(roundTo(6.8125), 6.875);
});

test('measurement table matches the sheet (Size 8)', () => {
  const { table: t } = compute({ ...DEFAULTS });
  const row = (r) => [r.exact, r.plus1, r.half, r.quarter, r.F, r.B].map((v) => fmt(v));
  assert.deepEqual(row(t.bust), ['35 4/8', '36 4/8', '18 2/8', '9 1/8', '9 3/8', '8 7/8']);
  assert.deepEqual(row(t.waist), ['28', '29', '14 4/8', '7 2/8', '7 4/8', '7']);
  assert.deepEqual(row(t.hip), ['37 4/8', '38 4/8', '19 2/8', '9 5/8', '9 3/8', '9 7/8']);
});

test('every step value matches the handwritten answers', () => {
  const c = compute({ ...DEFAULTS });
  const d = (n, l) => val(c, n, l).display;
  assert.equal(d('1', 'a.'), '8 4/8');
  assert.equal(d('1', 'b.'), '19 2/8');
  assert.equal(d('1', 'd.'), '9 7/8');
  assert.equal(d('1', 'e.'), '9 3/8');
  assert.equal(d('3', 'Back Waist'), '7');
  assert.equal(d('3', 'Back Dart Opening'), '1 2/8');
  assert.equal(d('3', 'BSS'), '8 2/8');
  assert.equal(d('4', 'Front Waist'), '7 4/8');
  assert.equal(d('4', 'Front Dart Opening'), '1 4/8');
  assert.equal(d('4', 'FSS'), '9');
  assert.equal(d('4a', 'Location'), '3 4/8');
  assert.equal(d('5', 'FWL'), '13');
  assert.equal(d('6', 'FNW'), '3');
  assert.equal(d('7', 'FNH'), '2 5/8');
  assert.equal(d('8', 'FSL'), '1');
  assert.equal(d('9', 'Shoulder'), '4 6/8');
  assert.equal(d('10', 'Bust point'), '9 4/8');
  assert.equal(d('11', 'BWL'), '14 2/8');
  assert.equal(d('12', 'BNW'), '3 2/8');
  assert.equal(d('13', 'BNH'), '1 5/8');
  assert.equal(d('14', 'a.'), '6 4/8');
  assert.equal(d('14', 'b.'), '7');
  assert.equal(d('15', 'BSL'), '4');
  assert.equal(d('16', 'Shoulder'), '4 6/8');
  assert.equal(d('18', 'a.'), '9 3/8');
  assert.equal(d('18', 'b.'), '8 7/8');
  assert.equal(d('19', 'USL'), '6 7/8');
});

test('geometry follows the instructions', () => {
  const c = compute({ ...DEFAULTS });
  const p = c.pts;
  near(p.CFW.x, 19.25, 'square width');
  near(p.CBH.y, -8.5, 'square height');
  near(p.NCB.x, 0.5, 'NCB');
  near(p.BSS.x - p.NCB.x, 8.25, 'BSS from NCB');
  near(p.CFW.x - p.FSS.x, 9, 'FSS from CF');
  near(c.darts.back.x, (p.NCB.x + p.BSS.x) / 2, 'back dart halfway NCB-BSS');
  near(c.darts.back.r.x - c.darts.back.l.x, 1.25, 'back dart opening');
  near(p.CFW.x - c.darts.front1.x, 3.5, '1st dart location');
  near(c.darts.front2.x, (p.FSS.x + c.darts.front1.x) / 2, '2nd dart halfway');
  near(c.darts.front1.r.x - c.darts.front1.l.x, 0.75, '1st dart opening');
  near(Math.hypot(p.FSP.x - p.FNH.x, p.FSP.y - p.FNH.y), 4.75, 'front shoulder length');
  near(p.FSP.y, p.FNW.y + 1, 'front shoulder lands on FSL');
  near(Math.hypot(p.BSP.x - p.BNH.x, p.BSP.y - p.BNH.y), 4.75, 'back shoulder length');
  near(p.BSP.y, p.BC.y + 4, 'back shoulder lands on BSL');
  near(Math.hypot(p.frontShoulderGuide.x - p.FSP.x, p.frontShoulderGuide.y - p.FSP.y), 0.375, 'front 3/8 guide');
  // perpendicular
  const dot = (p.FSP.x - p.FNH.x) * (p.frontShoulderGuide.x - p.FSP.x) + (p.FSP.y - p.FNH.y) * (p.frontShoulderGuide.y - p.FSP.y);
  near(dot, 0, 'guide perpendicular');
  near(p.dart1Top.y - p.BustPt.y, 9.5, 'bust point down from shoulder');
  near(p.CBChest.y, (14.25 + p.BustPt.y) / 2, 'chest halfway BWL & bust');
  near(p.CFW.x - p.FC.x, 6.5, 'FC');
  near(p.BC.x, 7, 'BC');
  near(p.CFW.x - p.frontBustMark.x, 9.375, 'front bust');
  near(c.darts.front1.apex.y, p.BustPt.y - 1, '1st dart 1" below bust');
  near(c.darts.front2.apex.y, p.BustPt.y - 2, '2nd dart 2" below bust');
  near(Math.hypot(p.frontUSLTop.x - p.FSS.x, p.frontUSLTop.y), 6.875, 'front USL length');
  near(Math.hypot(p.backUSLTop.x - p.BSS.x, p.backUSLTop.y), 6.875, 'back USL length');
  // back dart tip 1" below chest along shoulder-mid -> dart line
  const m = p.backShoulderMid, a = p.backDartApex, l = p.backDartLoc;
  const cross = (a.x - m.x) * (l.y - m.y) - (a.y - m.y) * (l.x - m.x);
  near(cross, 0, 'back dart tip on guide line');
  assert.ok(a.y < p.CBChest.y);
  // back bust mark = new CB at bust + 8 7/8 + skipped dart
  near(p.backBustMark.x - p.ncbAtBust.x, 8.875 + val(c, '18', 'Back dart').value, 'back bust');
  assert.ok(p.frontUSLGuide.x > p.frontUSLTop.x, 'front guide squares right');
  assert.ok(p.backUSLGuide.x < p.backUSLTop.x, 'back guide squares left');
});

test('remove second front dart', () => {
  const a = compute({ ...DEFAULTS });
  const c = compute({ ...DEFAULTS }, { removeSecondDart: true });
  assert.equal(c.darts.front2, null);
  near(c.pts.FSS.x - a.pts.FSS.x, 0.5, 'FSS in 4/8');
  near(c.darts.front1.r.x - c.darts.front1.l.x, 1.0, 'opening +1/8 each side');
  near(c.darts.front1.apex.y, c.pts.BustPt.y, 'extend depth 1" from 1" below bust');
  near(Math.hypot(c.pts.frontUSLTop.x - c.pts.FSS.x, c.pts.frontUSLTop.y), 6.875, 'USL re-drafted');
  assert.ok(c.steps.some((s) => s.n === 'R'));
  // waist total unchanged: removed 6/8 = moved 4/8 + widened 2/8
});

test('sixteenths rounding option', () => {
  const c = compute({ ...DEFAULTS }, { den: 16 });
  assert.equal(val(c, '19', 'USL').display, '6 13/16');
  assert.equal(val(c, '7', 'FNH').display, '2 9/16');
});

test('invalid input rejected', () => {
  assert.throws(() => compute({ ...DEFAULTS, bust: NaN }), /Bust/);
  assert.throws(() => compute({ ...DEFAULTS, shoulderLength: 0.5 }), /Shoulder/);
});

test('renderers produce valid output', () => {
  const c = compute({ ...DEFAULTS });
  const ops = buildOps(c);
  const svg = toSVG(ops, boundsOf(c));
  assert.match(svg, /^<svg/);
  assert.ok(!/NaN/.test(svg));
  const fit = pdfFit(ops, boundsOf(c), 'T', 'letter', ['a']);
  assert.match(fit, /^%PDF-1\.4/);
  assert.match(fit, /%%EOF$/);
  assert.ok(!/NaN/.test(fit));
  const t = pdfTiled(ops, boundsOf(c), 'T', 'letter');
  assert.equal((t.pdf.match(/\/Type \/Page /g) || []).length, t.pages);
  assert.ok(t.pages > 1);
  // xref offsets point at objects
  const xref = +t.pdf.match(/startxref\n(\d+)/)[1];
  assert.equal(t.pdf.slice(xref, xref + 4), 'xref');
  const offs = [...t.pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => +m[1]);
  offs.forEach((o, i) => assert.equal(t.pdf.slice(o, o + String(i + 1).length + 6), `${i + 1} 0 obj`));
  assert.match(pdfText([{ text: 'hello ½ × −' }]), /hello 1\/2 x -/);
});
