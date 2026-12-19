// OpenCascade (OCCT), the open CAD kernel behind FreeCAD and many industrial tools, rebuilds every pattern piece
// as an exact CAD face from its lines and Bezier curves. Test-only: its WebAssembly is about 23 MB, too big for the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { pieceOutlines } from '../js/draw.js';
import { exactLength, area } from '../js/geometry.js';

const dist = createRequire(import.meta.url).resolve('replicad-opencascadejs/package.json').replace(/package\.json$/, 'dist/replicad_single.js');
const oc = await (await import(dist)).default();
const pt = (q) => new oc.gp_Pnt(q.x, q.y, 0);

/** Edges of one path ([{ M }, { L }, { C }]); zero-length steps skipped. */
function edgesOf(d) {
  const out = [];
  let cur = null;
  for (const s of d) {
    if (s.M) { cur = s.M; continue; }
    const end = s.L ?? s.C[2];
    if (Math.hypot(end.x - cur.x, end.y - cur.y) > 1e-9) {
      if (s.L) out.push(new oc.BRepBuilderAPI_MakeEdge(pt(cur), pt(end)).Edge());
      else {
        const poles = new oc.NCollection_Array1_gp_Pnt(1, 4);
        [cur, ...s.C].forEach((q, i) => poles.SetValue(i + 1, pt(q)));
        out.push(new oc.BRepBuilderAPI_MakeEdge(new oc.Geom_BezierCurve(poles)).Edge());
      }
    }
    cur = end;
  }
  return out;
}
const length = (d) => {
  let s = 0;
  for (const e of edgesOf(d)) { const g = new oc.GProp_GProps(); oc.BRepGProp.LinearProperties(e, g, false, false); s += g.Mass(); }
  return s;
};
function face(piece) {
  const wire = new oc.BRepBuilderAPI_MakeWire();
  for (const d of piece.paths) for (const e of edgesOf(d)) wire.Add(e);
  assert.ok(wire.IsDone(), 'the edges join into one wire');
  const f = new oc.BRepBuilderAPI_MakeFace(wire.Wire(), true);
  assert.ok(f.IsDone(), 'a face');
  return f.Face();
}

const patterns = () => {
  const out = [compute({ ...DEFAULTS }, { seam: 0.625 }), compute({ ...DEFAULTS }, { pattern: 1 }), computeSkirt({ ...DEFAULTS }, {})];
  for (const [bust, waist, hip] of [[32, 24, 34], [38, 30, 41], [44, 36, 47]]) {
    const m = { ...DEFAULTS, bust, waist, hip };
    out.push(compute(m, {}), computeSkirt(m, {}));
  }
  return out;
};

test('OCCT: every piece is a valid closed CAD face with the expected area', () => {
  for (const c of patterns()) {
    for (const piece of pieceOutlines(c)) {
      const f = face(piece);
      assert.ok(new oc.BRepCheck_Analyzer(f, true, false).IsValid(), `${c.garment} piece is valid`);
      const g = new oc.GProp_GProps(); oc.BRepGProp.SurfaceProperties(f, g, false, false);
      const flat = Math.abs(area(piece.pts));
      assert.ok(Math.abs(Math.abs(g.Mass()) - flat) / flat < 0.002, `${c.garment} area ${g.Mass()} vs ${flat}`);
    }
  }
});

test('OCCT and FreeSewing agree on every edge length', () => {
  for (const c of patterns()) {
    for (const piece of pieceOutlines(c)) {
      for (const d of piece.paths) assert.ok(Math.abs(length(d) - exactLength(d)) < 1e-3, `${c.garment}: ${length(d)} vs ${exactLength(d)}`);
    }
  }
});
