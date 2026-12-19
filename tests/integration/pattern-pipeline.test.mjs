// Integration: a profile goes through every module that turns it into a pattern and its files, as the app chains them:
// share link -> profile -> draft -> drawing -> SVG, PDF (fit and tiled), DXF -> geometry check -> Full CAD check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../../js/calc.js';
import { computeSkirt } from '../../js/skirt.js';
import { makeProfile, encodeShare, decodeShare } from '../../js/profiles.js';
import { buildOps, toSVG, contentBounds, withLabelsPlaced, pieceOutlines } from '../../js/draw.js';
import { pdfFit, pdfTiled } from '../../js/pdf.js';
import { toDXF, dxfPieces } from '../../js/dxf.js';
import { geometryReport, cadPieces } from '../../js/geometry.js';
import { loadOcct, loadEzdxf, occtCheck, dxfAudit, cadReport } from '../../js/cad.js';

const vendor = new URL('../../vendor/', import.meta.url);
const oc = await loadOcct(new URL('opencascade/', vendor).pathname);
const py = await loadEzdxf(new URL('pyodide/', vendor).pathname, async (p) => new Uint8Array(readFileSync(new URL(`pyodide/${p}`, vendor))));

const FIGURES = [
  ['Size 8', { ...DEFAULTS }],
  ['petite', { ...DEFAULTS, bust: 31, waist: 24, hip: 33, frontWaistLength: 12, backWaistLength: 13.5 }],
  ['plus', { ...DEFAULTS, bust: 46, waist: 39, hip: 50 }],
];
const draft = (p) => (p.garment === 'skirt' ? computeSkirt : compute)(p.m, { seam: 0.5, removeSecondDart: p.removeSecondDart });

for (const garment of ['bodice', 'skirt']) {
  for (const [label, m] of FIGURES) {
    test(`${garment}, ${label}: share link to every file, all checks clean`, () => {
      const sent = { ...makeProfile(`${label} ${garment}`, m), garment };
      const back = decodeShare(`?${encodeShare(sent)}`);
      assert.ok(back.ok, back.error);
      assert.deepEqual(back.profile.m, sent.m, 'measurements survive the link');
      const c = draft(back.profile);
      assert.deepEqual(c.pts, draft(sent).pts, 'the same pattern on both phones');

      const ops = buildOps(c, { labels: true, guides: true });
      const placed = withLabelsPlaced(ops, 0.18);
      const svg = toSVG(placed, contentBounds(placed, 0.18), { pxPerIn: 40, textIn: 0.18 });
      assert.match(svg, /^<svg[^>]+viewBox="0 0 [\d.]+ [\d.]+"/);
      const tiled = pdfTiled(ops, label);
      assert.ok(tiled.pages >= tiled.rows * tiled.cols && tiled.rows * tiled.cols >= 1, JSON.stringify([tiled.pages, tiled.rows, tiled.cols]));
      for (const pdf of [pdfFit(ops, label), tiled.pdf]) assert.ok(pdf.startsWith('%PDF-') && pdf.endsWith('%%EOF'));

      const outlines = pieceOutlines(c), dxf = toDXF(c, { size: label });
      assert.equal(dxfPieces(c).length, outlines.length);
      const report = geometryReport(c);
      assert.ok(report.ok, JSON.stringify(report.failed));

      const occt = occtCheck(oc, cadPieces(c)), audit = dxfAudit(py, dxf);
      assert.equal(audit.blocks.length, outlines.length);
      assert.ok(cadReport({ occt, dxf: audit }).every((l) => l.ok), JSON.stringify({ occt, audit }));
    });
  }
}
