// The Full CAD check with the vendored engines, in Node: OpenCascade rebuilds every piece; ezdxf audits every DXF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { cadPieces } from '../js/geometry.js';
import { toDXF } from '../js/dxf.js';
import { loadOcct, loadEzdxf, occtCheck, dxfAudit, cadReport } from '../js/cad.js';

const vendor = new URL('../vendor/', import.meta.url);
const oc = await loadOcct(new URL('opencascade/', vendor).pathname);
const py = await loadEzdxf(new URL('pyodide/', vendor).pathname, async (p) => new Uint8Array(readFileSync(new URL(`pyodide/${p}`, vendor))));

const patterns = () => {
  const out = [[compute({ ...DEFAULTS }, { seam: 0.625 }), 2], [compute({ ...DEFAULTS }, { pattern: 1 }), 2], [computeSkirt({ ...DEFAULTS }, { seam: 0.5 }), 3]];
  for (const [bust, waist, hip] of [[32, 24, 34], [38, 30, 41], [44, 36, 47]]) {
    const m = { ...DEFAULTS, bust, waist, hip };
    out.push([compute(m, {}), 2], [computeSkirt(m, {}), 3]);
  }
  return out;
};

test('OpenCascade: every piece is a valid CAD face; area and every edge length agree with the drawing', () => {
  for (const [c, n] of patterns()) {
    const r = occtCheck(oc, cadPieces(c));
    assert.equal(r.length, n);
    for (const p of r) assert.ok(p.valid && p.areaOk && p.lengthsOk, `${c.garment} ${JSON.stringify(p)}`);
  }
});

test('OpenCascade: a broken piece is reported, not thrown', () => {
  const [piece] = cadPieces(compute({ ...DEFAULTS }, {}));
  const open = { ...piece, paths: piece.paths.slice(0, 3) }; // edges that do not close
  const [r] = occtCheck(oc, [open]);
  assert.equal(r.valid && r.areaOk, false);
  const [wrong] = occtCheck(oc, [{ ...piece, flatArea: piece.flatArea * 2, lengths: piece.lengths.map((l) => l + 1) }]);
  assert.deepEqual([wrong.valid, wrong.areaOk, wrong.lengthsOk], [true, false, false]);
  assert.deepEqual(cadReport({ occt: [wrong, r], dxf: { version: 'AC1015', errors: 1, fixes: 0, blocks: ['P1'], layers: ['0'] } }).map((l) => l.ok), [false, false, false]);
});

test('ezdxf audits every exported DXF clean: R12, AAMA blocks and layers', () => {
  for (const [c, n] of patterns()) {
    const a = dxfAudit(py, toDXF(c, { size: '8' }));
    assert.deepEqual([a.version, a.errors, a.fixes, a.blocks.length], ['AC1009', 0, 0, n]);
    const lines = cadReport({ occt: occtCheck(oc, cadPieces(c)), dxf: a });
    assert.ok(lines.every((l) => l.ok), JSON.stringify(lines));
    assert.match(lines.at(-1).text, /^ezdxf: DXF R12 \(as DXF-AAMA requires\), 0 errors, 0 fixes/);
  }
});

test('the worker: loads the engines once, reports stages, then results or the error', async () => {
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(m) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    await import('../js/cadworker.js');
    const c = compute({ ...DEFAULTS }, {});
    await globalThis.self.onmessage({ data: { pieces: cadPieces(c), dxf: toDXF(c, { size: '8' }) } });
    assert.deepEqual(sent.slice(0, 2), [{ stage: 'OpenCascade' }, { stage: 'ezdxf' }]);
    assert.equal(sent[2].occt.length, 2);
    assert.equal(sent[2].dxf.errors, 0);
    await globalThis.self.onmessage({ data: { pieces: null, dxf: '' } });
    assert.ok(sent.at(-1).error);
  } finally { globalThis.fetch = realFetch; delete globalThis.self; }
});
