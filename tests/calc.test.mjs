import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, DEFAULTS, fmt, parseInches, roundTo, cleanCurves, CURVE_DEFAULTS } from '../js/calc.js';
import { buildOps, toSVG, contentBounds, textWidth, armholePath, pieceOutlines, offsetOutline, withLabelsPlaced, labelBoxes, placeLabels, applyPlacement, helveticaEm, toAscii, printable, winCode } from '../js/draw.js';
import { pdfFit, pdfTiled, pdfText, tiledPages, fitPage, tilePlan, tileName, patternBounds, PAGE } from '../js/pdf.js';
import { pngWithDpi, crc32 } from '../js/png.js';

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
  // decimal comma (iOS keypad in comma-decimal locales)
  assert.equal(parseInches('35,5'), 35.5);
  assert.equal(parseInches('4,75'), 4.75);
  // a tiny negative that rounds to zero is "0", not "-0"
  assert.equal(fmt(-0.01), '0');
  assert.equal(fmt(-0.375), '-3/8');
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
  near(p.CFW.x, 19.25 + 3, 'square width plus 3" gap');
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
  const b = contentBounds(ops, 0.26);
  const svg = toSVG(ops, b);
  assert.match(svg, /^<svg/);
  assert.ok(!/NaN|undefined/.test(svg));
  const fit = pdfFit(ops, 'T', 'letter', ['a']);
  assert.match(fit, /^%PDF-1\.4/);
  assert.match(fit, /%%EOF$/);
  assert.ok(!/NaN|undefined/.test(fit));
  const t = pdfTiled(ops, 'T', 'letter');
  assert.equal((t.pdf.match(/\/Type \/Page /g) || []).length, t.pages);
  assert.equal(t.pages, t.rows * t.cols + 1, 'tiles plus a cover page');
  assert.ok(!/NaN|undefined/.test(t.pdf));
  // xref offsets point at objects
  const xref = +t.pdf.match(/startxref\n(\d+)/)[1];
  assert.equal(t.pdf.slice(xref, xref + 4), 'xref');
  const offs = [...t.pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => +m[1]);
  offs.forEach((o, i) => assert.equal(t.pdf.slice(o, o + String(i + 1).length + 6), `${i + 1} 0 obj`));
  // every content stream's /Length is exact
  for (const m of t.pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const startAt = m.index + m[0].length;
    assert.equal(t.pdf.slice(startAt + +m[1], startAt + +m[1] + 10), '\nendstream');
  }
  assert.match(pdfText([{ text: 'hello ½ × −' }]), /hello \\275 \\327 -/);
  // exported SVG declares its size in inches, so its 1 inch test square is 1 inch in any viewer
  const phys = toSVG(ops, b, { pxPerIn: 72, physical: true });
  assert.match(phys, new RegExp(`^<svg [^>]*width="${(b.maxX - b.minX).toFixed(4)}in" height="${(b.maxY - b.minY).toFixed(4)}in"`));
  assert.match(svg, /^<svg [^>]*width="[\d.]+" /);
});

test('SVG export: title band with the logo, 1 inch test square band', () => {
  const ops = buildOps(compute({ ...DEFAULTS }));
  const b = contentBounds(ops, 0.2);
  const S = 72, H = (b.maxY - b.minY) * S;
  const height = (svg) => +svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)[1];
  const plain = toSVG(ops, b, { pxPerIn: S });
  const full = toSVG(ops, b, { pxPerIn: S, title: 'Basic Bodice Block <Ana & Bea>', logo: '<svg id="logo"/>', testSquare: true });
  assert.equal(height(plain), +H.toFixed(1));
  assert.ok(Math.abs(height(full) - (H + 0.9 * S + 1.7 * S)) < 0.1, 'title band 0.9", test-square band 1.7"');
  assert.ok(full.includes(`<g transform="translate(21.6 14.4) scale(0.3600)"><svg id="logo"/></g>`), 'logo 1/2" high, top left');
  assert.ok(full.includes('x="68.4" y="39.6" font-size="21.6" font-weight="600" fill="#1c1c1e">Basic Bodice Block &lt;Ana &amp; Bea&gt;</text>'), 'title after the logo, escaped');
  assert.match(full, new RegExp(`<rect x="21.6" y="${(0.9 * S + H + 0.35 * S).toFixed(1)}" width="72" height="72" fill="none" stroke="#000"`));
  assert.ok(full.includes('>1 inch test square</text>') && full.includes('>Grid lines are 1 inch apart.</text>'));
  // a title without a logo starts at the margin; no test square without the option
  const noLogo = toSVG(ops, b, { pxPerIn: S, title: 'T' });
  assert.ok(noLogo.includes('<text x="21.6" y="39.6"') && !noLogo.includes('<g transform') && !noLogo.includes('test square'));
  assert.ok(!plain.includes('test square') && !plain.includes('font-weight="600"'));
});

/** Text runs drawn outside clipped (q ... Q) blocks: [{ x, size, bold, str }]. */
function pageTexts(content) {
  const unclipped = content.replace(/q [\d. ]+ re W n\n[\s\S]*?\nQ\n/g, '');
  return [...unclipped.matchAll(/\/F(\d) (-?[\d.]+) Tf (-?[\d.]+) (-?[\d.]+) Td \((.*?)\) Tj/g)]
    .map((m) => ({ bold: m[1] === '2', size: +m[2], x: +m[3], y: +m[4], str: m[5] }));
}

test('no PDF text runs off its page, even with long titles', () => {
  const c = compute({ ...DEFAULTS, bust: 35.9375 }, { removeSecondDart: true, den: 16 });
  const title = 'Basic Bodice Block (one front dart) - Bust 35 15/16, Waist 28 13/16, Hip 37 15/16';
  const lines = ['1/2 Hip: 19 7/16', 'Front Bust: 9 7/16  Back Bust: 8 15/16', 'BNW: 3 5/16  BNH: 1 11/16  BSL: 4 1/16'];
  for (const size of ['letter', 'a4']) {
    const pages = [...tiledPages(buildOps(c), title, size).pages, fitPage(buildOps(c), title, size, lines)];
    for (const pg of pages) {
      for (const t of pageTexts(pg.content)) {
        const right = t.x + textWidth(t.str, t.size, t.bold);
        assert.ok(t.x >= 0 && right <= pg.size[0] + 0.5, `${size}: "${t.str}" ends at ${right.toFixed(1)} > ${pg.size[0]}`);
        assert.ok(t.y >= 0 && t.y <= pg.size[1], `${size}: "${t.str}" at y ${t.y}`);
      }
    }
    assert.match(pages[1].content, /Trim on the dashed line/);
  }
});

test('neckline marks: 3/8 in from FWL and BWL along the neckline-width lines', () => {
  const c = compute({ ...DEFAULTS });
  const p = c.pts;
  near(p.frontNeckMark.y, p.FWL.y, 'front mark level with FWL');
  near(p.FWL.x - p.frontNeckMark.x, 0.375, 'front mark 3/8 from FWL');
  assert.ok(p.frontNeckMark.x > p.FNW.x, 'front mark between FWL and FNW');
  near(p.backNeckMark.y, p.BWL.y, 'back mark level with BWL');
  near(p.backNeckMark.x - p.BWL.x, 0.375, 'back mark 3/8 from BWL');
  // CF and CB keep their full waist lengths: the neckline meets CF at FWL and CB at BWL
  const ops = buildOps(c);
  const ends = ops.filter((o) => o.t === 'path').flatMap((o) => o.d.map((s) => s.M || s.L || s.C[2]));
  assert.ok(ends.some((q) => Math.abs(q.x - p.FWL.x) < 1e-9 && Math.abs(q.y - 13) < 1e-9));
  assert.ok(ends.some((q) => Math.abs(q.x) < 1e-9 && Math.abs(q.y - 14.25) < 1e-9));
});

test('armhole runs through the 3/8 markings and the chest point, square to shoulder and side seam', () => {
  const c = compute({ ...DEFAULTS });
  const p = c.pts;
  for (const [tip, g, chest, mk, ug, top, corner, dist] of [
    [p.FSP, p.frontShoulderGuide, p.FC, c.stages.frontUSL.arm.mark, p.frontUSLGuide, p.frontUSLTop, c.stages.frontUSL.arm.corner, 1],
    [p.BSP, p.backShoulderGuide, p.BC, p.backArmMark, p.backUSLGuide, p.backUSLTop, p.backArmCorner, 1.25],
  ]) {
    const d = armholePath(tip, g, chest, mk, ug, top);
    assert.deepEqual([d[0].M, d[1].L, d[2].C[2], d[3].C[2], d[4].C[2], d[5].L], [tip, g, chest, mk, ug, top]);
    // 45° mark: standard distance from the underarm corner, on the diagonal
    near(Math.hypot(mk.x - corner.x, mk.y - corner.y), dist, '45° distance');
    near(Math.abs(mk.x - corner.x), Math.abs(mk.y - corner.y), '45° angle');
    near(corner.x, chest.x, 'corner under chest point'); near(corner.y, ug.y, 'corner at USL marking level');
    const cross = (a, b, q) => (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x);
    near(cross(tip, g, d[2].C[0]), 0, 'start tangent on shoulder guide');
    near(cross(ug, top, d[4].C[1]), 0, 'end tangent on USL guide');
    near(cross(d[2].C[1], chest, d[3].C[0]), 0, 'smooth at chest');
    near(cross(d[3].C[1], mk, d[4].C[0]), 0, 'smooth at 45° mark');
  }
});

test('curve settings: standard defaults, clean out-of-range values, change the drawing', () => {
  assert.deepEqual(cleanCurves(null), { ...CURVE_DEFAULTS });
  assert.deepEqual(cleanCurves({ armBack: 99, neck: 'x', hip: 0.6 }), { ...CURVE_DEFAULTS, hip: 0.6 });
  const a = compute({ ...DEFAULTS }), b = compute({ ...DEFAULTS }, { curves: { armBack: 1.375 } });
  near(Math.hypot(b.pts.backArmMark.x - b.pts.backArmCorner.x, b.pts.backArmMark.y - b.pts.backArmCorner.y), 1.375, 'set 45° distance');
  assert.notDeepEqual(a.pts.backArmMark, b.pts.backArmMark);
  // a mark near or past the straight chest-USL line would give an S-shaped or bulging armhole: limited and flagged
  const deep = compute({ ...DEFAULTS }, { curves: { armBack: 2 } });
  assert.equal(deep.steps.find((x) => x.n === '20').lines[0].extra, 'limited by the armhole size');
  const { BC, backUSLGuide: G, backArmCorner: K, backArmMark: M } = deep.pts;
  const side = (q) => (G.x - BC.x) * (q.y - BC.y) - (G.y - BC.y) * (q.x - BC.x);
  assert.ok(side(M) * side(K) > 0, 'mark stays on the corner side of the chest-USL line');
  assert.equal(compute({ ...DEFAULTS }, { curves: { armFront: 0.5 } }).summary.curves.armFront, 0.5);
  const big = compute({ ...DEFAULTS }, { curves: { armBack: 3 } });
  assert.ok(big.steps.find((x) => x.n === '20').lines[0].extra === 'limited by the armhole size' || Math.hypot(big.pts.backArmMark.x - big.pts.backArmCorner.x, big.pts.backArmMark.y - big.pts.backArmCorner.y) > 2.99);
});

test('step-by-step view: each step adds its own highlighted work; later steps replace earlier marks', () => {
  for (const removeSecondDart of [false, true]) {
    const c = compute({ ...DEFAULTS }, { removeSecondDart });
    const keys = c.steps.map((s) => s.n);
    const finished = buildOps(c);
    assert.ok(finished.every((o) => !o.hl), 'finished pattern has no highlight');
    for (const k of keys) {
      const ops = buildOps(c, { upto: k });
      assert.ok(ops.some((o) => o.hl && o.s === k), `step ${k} draws something`);
      assert.ok(ops.every((o) => keys.indexOf(o.s) <= keys.indexOf(k)), `step ${k} shows nothing from later steps`);
    }
    // the last step shows exactly the finished pattern
    assert.equal(buildOps(c, { upto: keys.at(-1) }).length, finished.length);
    // back dart: first depth (5 6/8) from step 3 until step 17 replaces it
    const apexYs = (k) => buildOps(c, { upto: k }).filter((o) => o.t === 'path' && o.stroke !== '#8e8e93' && o.d.length === 3)
      .map((o) => o.d[1].L.y);
    assert.ok(apexYs('16').some((y) => Math.abs(y - 5.75) < 1e-9));
    assert.ok(!apexYs('17').some((y) => Math.abs(y - 5.75) < 1e-9));
    assert.ok(apexYs('17').some((y) => Math.abs(y - c.pts.backDartApex.y) < 1e-9));
    // removing the 2nd dart replaces the original FSS work
    const hasFSS0 = (k) => buildOps(c, { upto: k }).some((o) => o.t === 'text' && o.text === 'FSS' && Math.abs(o.x - c.stages.FSS0.x) < 1e-9);
    assert.ok(hasFSS0('20'));
    assert.equal(hasFSS0(keys.at(-1)), !removeSecondDart);
  }
});

test('tiling: every page holds part of the pattern; the cheaper orientation wins', () => {
  for (const size of ['letter', 'a4']) {
    for (const opt of [{}, { removeSecondDart: true }]) {
      const c = compute({ ...DEFAULTS }, opt);
      const ops = buildOps(c);
      const b = patternBounds(ops);
      const plan = tilePlan(b, size);
      // a sample of points along every path
      const pts = [];
      for (const o of ops.filter((x) => x.t === 'path')) {
        let prev = null;
        for (const s of o.d) {
          const q = s.M || s.L || s.C[2];
          if (prev) for (let t = 0; t <= 1; t += 0.02) pts.push({ x: prev.x + (q.x - prev.x) * t, y: prev.y + (q.y - prev.y) * t });
          prev = q;
        }
      }
      for (let r = 0; r < plan.rows; r++) {
        for (let k = 0; k < plan.cols; k++) {
          const x0 = b.minX + k * plan.tw, y1 = b.maxY - r * plan.th;
          assert.ok(pts.some((q) => q.x >= x0 && q.x <= x0 + plan.tw && q.y <= y1 && q.y >= y1 - plan.th), `${size} ${tileName(r, k)} is blank`);
        }
      }
      const [W, H] = PAGE[size];
      const other = plan.orientation === 'portrait'
        ? Math.ceil((b.maxX - b.minX) / ((H - 72) / 72)) * Math.ceil((b.maxY - b.minY) / ((W - 72) / 72))
        : Math.ceil((b.maxX - b.minX) / ((W - 72) / 72)) * Math.ceil((b.maxY - b.minY) / ((H - 72) / 72));
      assert.ok(plan.tiles <= other);
    }
  }
  // Size 8 on Letter, 3" gap included: 12 pages
  assert.equal(tilePlan(patternBounds(buildOps(compute({ ...DEFAULTS }))), 'letter').tiles, 12);
});

test('scaled-to-fit page: larger-scale orientation, labels at least 6 pt', () => {
  for (const size of ['letter', 'a4']) {
    const c = compute({ ...DEFAULTS });
    const pg = fitPage(buildOps(c), 'T', size, ['a', 'b']);
    assert.ok(pg.labelPt >= 6 - 1e-6, `labels ${pg.labelPt} pt`);
    const s = pg.scale * 72;
    const b = patternBounds(buildOps(c), pg.labelPt / s);
    const [W, H] = PAGE[size];
    const portrait = Math.min((W - 60) / (b.maxX - b.minX), (H - 60 - 36 - 22) / (b.maxY - b.minY));
    const landscape = Math.min((H - 60) / (b.maxX - b.minX), (W - 60 - 36 - 22) / (b.maxY - b.minY));
    assert.deepEqual(pg.size, portrait >= landscape ? [W, H] : [H, W]);
    assert.ok(Math.abs(s - Math.max(portrait, landscape)) < 1e-6);
  }
});

test('labels never overlap each other, at print and at screen sizes', () => {
  for (const opt of [{}, { removeSecondDart: true }]) {
    const c = compute({ ...DEFAULTS }, opt);
    for (const textIn of [0.18, 0.2, 0.26]) {
      const placed = withLabelsPlaced(buildOps(c), textIn);
      const boxes = labelBoxes(placed, textIn);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1), `${textIn}: "${a.text}" overlaps "${b.text}"`);
      }
    }
    // big screen labels (zoomed out): colliding labels are dropped rather than overlapped
    const all = buildOps(c, { all: true });
    const pl = placeLabels(all, 0.7, { drop: true });
    const kept = labelBoxes(applyPlacement(all, pl), 0.7);
    for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) {
      const a = kept[i], b = kept[j];
      assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1), `screen: "${a.text}" overlaps "${b.text}"`);
    }
    assert.ok(kept.length >= 20, `kept ${kept.length} labels`);
  }
});

test('label widths use the Helvetica metrics the PDF prints with', () => {
  assert.equal(helveticaEm('FNW'), (611 + 722 + 944) / 1000);
  assert.equal(helveticaEm('Bust Point'), (667 + 556 + 500 + 278 + 278 + 667 + 556 + 222 + 556 + 278) / 1000);
  assert.equal(helveticaEm('BACK', true), (722 + 722 + 722 + 722) / 1000);
  assert.equal(textWidth('ii', 10), 4.44);
  // non-ASCII is measured as the PDF prints it
  assert.equal(toAscii('½ “x” — é'), '1/2 "x" - ?');
  assert.equal(toAscii('a 45° line'), 'a 45 deg line', 'step 20 text prints without "?"');
  assert.equal(helveticaEm('½'), 0.834); assert.equal(helveticaEm('•', true), 0.35);
  // names and words of western Europe and the Philippines are printed as they are, by their codes, and measured
  assert.equal(helveticaEm('Peña Renée'), helveticaEm('Pena Renee')); assert.equal(printable('Peña, Šárka, Győr → 王 “x” ₱'), 'Peña, Šárka, Gyor -> ? “x” ?');
  assert.match(pdfText([{ text: 'Parañaque (Š) “é” • –' }]), /\(Para\\361aque \\\(\\212\\\) \\223\\351\\224 \\225 \\226\)/);
  assert.deepEqual(['A', 'ñ', '€', 'Ÿ', '\x81', '王'].map(winCode), [65, 241, 128, 159, null, null]);
});

test('labels never overlap in a wider screen font either', () => {
  const wide = (t, bold) => helveticaEm(t, bold) * 1.18; // e.g. a fallback sans wider than Helvetica
  for (const opt of [{}, { removeSecondDart: true }]) {
    const c = compute({ ...DEFAULTS }, opt);
    const all = buildOps(c, { all: true });
    for (const textIn of [0.09, 0.2, 0.35]) {
      const pl = placeLabels(all, textIn, { drop: true, measure: wide });
      const kept = labelBoxes(applyPlacement(all, pl), textIn, wide);
      for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) {
        const a = kept[i], b = kept[j];
        assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1), `${textIn}: "${a.text}" overlaps "${b.text}"`);
      }
      // stepping through the draft reuses the same placement: every label of every step is one of these
      for (const st of c.steps) {
        const shown = applyPlacement(buildOps(c, { upto: st.n }), pl).filter((o) => o.t === 'text');
        for (const o of shown) assert.ok(pl.has(`${o.text}|${o.x.toFixed(4)}|${o.y.toFixed(4)}`), `step ${st.n}: ${o.text} not laid out`);
      }
      if (textIn <= 0.2) assert.ok(kept.length >= 24, `${textIn}: kept ${kept.length} labels`);
    }
  }
});

test('PNG resolution chunk', () => {
  // 1x1 PNG
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const out = Buffer.from(pngWithDpi(png, 150));
  const chunks = [];
  for (let i = 8; i < out.length;) {
    const len = out.readUInt32BE(i);
    const type = out.subarray(i + 4, i + 8).toString('latin1');
    const data = out.subarray(i + 8, i + 8 + len);
    const crc = out.readUInt32BE(i + 8 + len);
    assert.equal(crc32(out.subarray(i + 4, i + 8 + len)), crc, `${type} CRC`);
    chunks.push({ type, data });
    i += 12 + len;
  }
  assert.deepEqual(chunks.map((ch) => ch.type), ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  const ph = Buffer.from(chunks[1].data);
  assert.equal(ph.readUInt32BE(0), 5906);
  assert.equal(ph.readUInt32BE(4), 5906);
  assert.equal(ph[8], 1);
  // replacing keeps a single pHYs
  const again = pngWithDpi(out, 300);
  assert.equal(Buffer.from(again).toString('latin1').split('pHYs').length - 1, 1);
});

test('errors name the side and the measurements to check', () => {
  assert.throws(() => compute({ ...DEFAULTS, bustPoint: 95 }), /Back shoulder: .*Bust Point/);
  assert.throws(() => compute({ ...DEFAULTS, shoulderLength: 1 }), /Front shoulder: .*Neckline/);
});

test('back shoulder landing left of BC is not reported as within the 2" line', () => {
  const c = compute({ ...DEFAULTS, backChest: 16 });
  const l = val(c, '16', 'BSL line');
  assert.ok(l.value < 0);
  assert.match(l.extra, /left of BC/);
});

test('patterns 1 and 2, 3" gap, darts below the waist', () => {
  for (const pattern of [1, 2]) {
    const c = compute({ ...DEFAULTS }, { pattern });
    assert.equal(c.pattern, pattern);
    assert.equal(!!c.darts.front2, pattern === 1, 'pattern 1 = 2 front darts, pattern 2 = 1');
    near(c.pts.sideHipF.x - c.pts.sideHip.x, 3, 'gap at side hip');
    near(c.pts.sideHipF.y, c.pts.sideHip.y, 'side hips level');
    assert.ok(c.pts.FSS.x - c.pts.BSS.x > 3, 'side seams more than 3" apart at waist');
    // Size 8: 9 4/8 -> row 9"-10": back leg 4 1/2, front leg 6 1/2; openings the same as above the waist
    const legs = (d) => [Math.hypot(d.tip.x - d.l.x, d.tip.y - d.l.y), Math.hypot(d.tip.x - d.r.x, d.tip.y - d.r.y)];
    const same = (dart, low, leg) => {
      near(low.l.x, dart.l.x, 'same waist point l'); near(low.r.x, dart.r.x, 'same waist point r');
      near(low.tip.y, -leg, 'leg length'); const [a, b] = legs(low); near(a, b, 'legs equal');
      assert.ok(low.d.every((q) => !q.C), 'straight legs');
    };
    same(c.darts.back, c.darts.back.lower, 4.5);
    same(c.darts.front1, c.darts.front1.lower, 6.5);
    if (pattern === 1) same(c.darts.front2, c.darts.front2.lower, 6.5); // one-dart row: 2nd dart as long as the 1st
    near(c.pts.BSSlow.x, c.pts.BSS.x, 'back side seam straight through the waist');
    near(c.pts.FSSlow.x, c.pts.FSS.x, 'front side seam straight through the waist');
    assert.ok(['21', '22'].every((n) => c.steps.some((s) => s.n === n)));
  }
  // short waist-hip level: tips stay 1" above hip
  const s = compute({ ...DEFAULTS, waistHipLevel: 4 }, { pattern: 2 });
  near(s.darts.back.lower.tip.y, -3, 'clamped back');
  near(s.darts.front1.lower.tip.y, -3, 'clamped front');
  assert.equal(compute({ ...DEFAULTS }, { removeSecondDart: true }).pattern, 2, 'legacy flag');
});

test('cutting layout: seam allowance outside every edge except the front fold', () => {
  for (const pattern of [1, 2]) {
    const c = compute({ ...DEFAULTS }, { pattern, seam: 0.625 });
    assert.ok(c.steps.some((s) => s.n === 'C'));
    const [back, front] = pieceOutlines(c);
    for (const piece of [back, front]) {
      const off = offsetOutline(piece);
      // every offset point is at least ~the allowance from the outline (sampled distance), unless on the fold
      const distToOutline = (q) => Math.min(...piece.pts.map((a, i) => {
        const b = piece.pts[(i + 1) % piece.pts.length];
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
        return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
      }));
      const ds = off.map(distToOutline);
      assert.ok(Math.max(...ds) <= 0.625 * 3 + 1e-6, 'mitre limit');
      if (piece === back) assert.ok(Math.min(...ds) > 0.6, 'back: allowance all round');
    }
    // front fold: CF line keeps no allowance
    const offF = offsetOutline(front);
    assert.ok(offF.some((q) => Math.abs(q.x - c.pts.CFW.x) < 1e-6), 'front fold on CF');
    assert.ok(Math.max(...offF.map((q) => q.x)) <= c.pts.CFW.x + 1e-6, 'nothing beyond the fold');
  }
  assert.equal(compute({ ...DEFAULTS }, { seam: 0.7 }).seam, 0, 'unknown allowance -> none');
});

test('waist dart intake chart rows', async () => {
  const { dartChartRow } = await import('../js/calc.js');
  assert.equal(dartChartRow(0.4).front.length, 0);
  assert.equal(dartChartRow(1.6).label, '1" - 2"');
  assert.equal(dartChartRow(2.5).label, '3" - 4"', 'rounds to nearest inch');
  assert.equal(dartChartRow(10).back[0].tip, 7);
  assert.ok(dartChartRow(5).inward && !dartChartRow(7).inward, 'front leg curved inward up to 6"');
  const small = compute({ ...DEFAULTS, hip: 37.5, waist: 35.75 }, { pattern: 2 });
  near(small.darts.back.lower.tip.y, -0.5, '1"-2": back leg 1/2');
  const r = dartChartRow(11.5); assert.ok(r.two); assert.deepEqual(r.front.map((d) => d.intake), [1.25, 0.5]);
  assert.ok(dartChartRow(14).warn);
  // Pattern 1 with an 11-12 difference: the 2nd front dart uses the chart's 2nd-dart leg
  const c = compute({ ...DEFAULTS, hip: 40, waist: 28.5 }, { pattern: 1 });
  near(c.darts.front2.lower.tip.y, -2.5, '2nd dart leg 2 1/2');
  near(c.darts.back.lower.tip.y, -3.5, 'back leg 3 1/2');
  assert.equal(c.darts.back.lower2, null, 'one back dart above, one below');
});

test('side seam shift below waist, chart suggestion, cutting labels, lengths', () => {
  for (const removeSecondDart of [true, false]) {
    const c = compute(DEFAULTS, { removeSecondDart, seam: 0.5 });
    const { backShift, frontShift } = c.summary;
    assert.equal(backShift, 0); assert.equal(frontShift, 0);
    const s21 = c.steps.find(s => s.n === '21').lines.map(l => l.label);
    // size 8 difference is a one-dart row: Pattern 1 gets the suggestion, Pattern 2 does not
    assert.equal(s21.includes('Chart suggests'), !removeSecondDart);
    const ops = buildOps(c, { lengths: true });
    const texts = ops.filter(o => o.t === 'text' && o.s === 'C').map(o => o.text);
    assert.ok(texts.includes('Cut 2') && texts.includes('Cut 1 on fold'));
    const lens = ops.filter(o => o.len);
    assert.ok(lens.length > 10);
  }
  const n = compute(DEFAULTS, { seam: 0 });
  assert.equal(buildOps(n, {}).filter(o => o.len).length, 0);
});

// ---------------- skirt (story 4-6) ----------------
const { computeSkirt } = await import('../js/skirt.js');
const { fieldsFor } = await import('../js/calc.js');
const skv = (c, n, label) => c.steps.find((s) => s.n === n).lines.find((l) => l.label === label).display;

test('skirt: Size 8 values follow the notes (pattern 1, two front darts)', () => {
  const c = computeSkirt(DEFAULTS, { pattern: 1 });
  assert.equal(c.garment, 'skirt');
  assert.deepEqual(c.steps.map((s) => s.n), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', 'WB1', 'WB2', 'WB3', 'C']);
  assert.equal(fmt(c.table.hip.half), '19 2/8');
  assert.equal(fmt(c.table.hip.quarter), '9 5/8');
  assert.equal(skv(c, '5', 'BSS from NCB'), '8 2/8');
  assert.equal(skv(c, '7', 'FSS from CF-Waist'), '8 4/8');
  assert.equal(skv(c, '8', '1st front dart from CF-Waist'), '3 4/8');
  assert.equal(skv(c, '6', 'Depth'), '5 6/8');
  assert.equal(skv(c, 'WB1', 'Waist band length'), '29 6/8');
  assert.equal(skv(c, 'WB2', 'Waist band width'), '3');
  assert.deepEqual(c.band.notches.map((v) => fmt(v)), ['4/8', '1 2/8', '29 2/8']);
  const p = c.pts;
  assert.equal(p.CBHn.x, -0.25); // CB-Hip out 2/8
  assert.equal(p.sideHipF.x - c.gap, 9.625 + 0.25); // front side seam in 2/8
  assert.equal(p.BSSr.y, 0.25); assert.equal(p.FSSr.y, 0.25); assert.equal(p.NCBl.y, -0.25);
  assert.equal(p.CBHem.y, -22);
  assert.ok(c.darts.front2);
  assert.equal(c.darts.front1.x - c.gap, 19.25 - 3.5);
});

test('skirt: pattern 2 has one front dart at ½ bust distance, FSS = ¼ waist + 6/8', () => {
  const c = computeSkirt(DEFAULTS, { pattern: 2 });
  assert.equal(skv(c, '7', 'FSS from CF-Waist'), '7 6/8');
  assert.equal(c.darts.front2, null);
  assert.equal(c.darts.front1.x - c.gap, 19.25 - 3.5);
});

test('skirt: bad input rejected; skirt fields only', () => {
  assert.throws(() => computeSkirt({ ...DEFAULTS, skirtLength: 0 }), /Skirt Length/);
  assert.throws(() => computeSkirt({ ...DEFAULTS, skirtLength: 8 }), /Waist-Hip Level/);
  // ½ bust distance past the front side seam: the 1st front dart has no room
  assert.throws(() => computeSkirt({ ...DEFAULTS, bustDistance: 16 }, { pattern: 2 }), /Front dart: ½ Bust Distance \(8\) reaches the front side seam/);
  assert.doesNotThrow(() => computeSkirt({ ...DEFAULTS, bustDistance: 16 }, { pattern: 1 }), 'two front darts: the side seam is further out');
  assert.deepEqual(fieldsFor('skirt').map(([k]) => k), ['waist', 'hip', 'bustDistance', 'waistHipLevel', 'skirtLength']);
  assert.ok(!fieldsFor('bodice').some(([k]) => k === 'skirtLength'));
  // the bodice ignores the skirt length
  assert.doesNotThrow(() => compute({ ...DEFAULTS, skirtLength: undefined }));
});

test('skirt: drawing, step-by-step, pieces with seam allowance, exports', () => {
  for (const pattern of [1, 2]) {
    const c = computeSkirt(DEFAULTS, { pattern, seam: 0.625 });
    for (const s of c.steps) assert.ok(buildOps(c, { upto: s.n }).some((o) => o.hl), `step ${s.n} highlights`);
    const ops = buildOps(c, { lengths: true });
    const texts = ops.filter((o) => o.t === 'text').map((o) => o.text);
    for (const t of ['BACK', 'FRONT', 'WAIST BAND', 'Cut 2', 'Cut 1 on fold', 'Cut 1']) assert.ok(texts.includes(t), t);
    assert.ok(texts.includes('29 6/8"'));
    const pcs = pieceOutlines(c);
    assert.equal(pcs.length, 3);
    assert.ok(pcs[1].sa.includes(0) && pcs[1].sa.includes(0.625)); // front fold at CF
    // seam allowance drawn for back and front only (the band's 2/8 lines are in its width)
    assert.equal(ops.filter((o) => o.s === 'C' && o.t === 'path' && o.d.length > 20).length, 2);
    const placed = withLabelsPlaced(ops, 0.2);
    const svg = toSVG(placed, contentBounds(placed, 0.2));
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.ok(pdfFit(ops, 'Skirt', 'letter').startsWith('%PDF'));
    const t = pdfTiled(ops, 'Skirt', 'letter');
    assert.ok(t.pdf.startsWith('%PDF') && !/NaN|undefined/.test(t.pdf) && t.pages > 1);
    assert.ok(!/NaN|undefined/.test(svg));
  }
});

test('for sale: lines and one size line only', async () => {
  const { saleOps, saleSizeLine } = await import('../js/draw.js');
  const { computeSkirt } = await import('../js/skirt.js');
  assert.equal(saleSizeLine('Size 8', { bust: 35.5, waist: 26, hip: 38 }), 'Size 8, B-35.5 W-26 H-38');
  for (const c of [compute(DEFAULTS, { seam: 0.5 }), computeSkirt(DEFAULTS, { seam: 0.5 })]) {
    const ops = saleOps(c, 'Size 8, B-35.5 W-28 H-37.5');
    const texts = ops.filter((o) => o.t !== 'path');
    assert.equal(texts.length, 1);
    assert.equal(texts[0].text, 'Size 8, B-35.5 W-28 H-37.5');
    assert.ok(!ops.some((o) => o.dash));
    const svg = toSVG(ops, contentBounds(ops, 0.2), { pxPerIn: 10, textIn: 0.2 });
    assert.equal((svg.match(/<text/g) || []).length, 1);
  }
});

test('for sale size line: skirt has no bust', async () => {
  const { saleSizeLine } = await import('../js/draw.js');
  assert.equal(saleSizeLine('Size 8', { bust: 35.5, waist: 26, hip: 38 }, 'skirt'), 'Size 8, W-26 H-38');
});

test('seam allowance never crosses the piece (sharp shoulder corner bevelled)', () => {
  const m = { bust: 36.625, waist: 30.5, hip: 39.5, frontWaistLength: 13.125, backWaistLength: 15.25, neckline: 13.5, bustPoint: 11.125,
    bustDistance: 6.75, shoulderLength: 4.125, frontChest: 13.625, backChest: 15.625, waistHipLevel: 9.125, skirtLength: 22 };
  const c = compute(m, { pattern: 2, seam: 0.625 });
  const cross = (a, b, p, q) => {
    const d = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
    return d(a, b, p) * d(a, b, q) < 0 && d(p, q, a) * d(p, q, b) < 0;
  };
  for (const piece of pieceOutlines(c)) {
    const off = offsetOutline(piece), P = piece.pts;
    for (let i = 0; i < off.length; i++) for (let j = 0; j < P.length; j++) {
      assert.ok(!cross(off[i], off[(i + 1) % off.length], P[j], P[(j + 1) % P.length]), 'cutting line crosses the piece');
    }
  }
});
