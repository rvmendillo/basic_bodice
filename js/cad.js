// Full CAD check: OpenCascade (the CAD kernel behind FreeCAD) rebuilds every pattern piece as an exact face from its
// lines and Bezier curves; ezdxf (the most used open DXF library, in Pyodide) audits the exported DXF. Pure: the engines
// are passed in, so the same code runs in the app's worker (js/cadworker.js) and in Node for the tests.

/** Load OpenCascade (replicad's build, about 23 MB of WebAssembly) from `dir` (a URL or a path ending in /). */
export async function loadOcct(dir) {
  const init = (await import(`${dir}replicad_single.js`)).default;
  return init({ locateFile: (f) => `${dir}${f}` });
}
/** The wheels ezdxf needs, all pure Python except numpy (Pyodide's build). */
export const WHEELS = ['numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl', 'fonttools-4.62.1-py3-none-any.whl',
  'pyparsing-3.3.2-py3-none-any.whl', 'typing_extensions-4.15.0-py3-none-any.whl', 'ezdxf-1.4.2-py3-none-any.whl'];
/** Load Pyodide from `dir`, then ezdxf from its wheels; `read(name)` gives a wheel's bytes. */
export async function loadEzdxf(dir, read) {
  const { loadPyodide } = await import(`${dir}pyodide.mjs`);
  const py = await loadPyodide({ indexURL: dir });
  for (const w of WHEELS) py.unpackArchive(await read(`wheels/${w}`), 'wheel');
  py.runPython('import ezdxf');
  return py;
}

/** Edges of one path ([{ M }, { L }, { C }]) as OpenCascade edges; zero-length steps skipped. */
function edgesOf(oc, d) {
  const pt = (q) => new oc.gp_Pnt(q.x, q.y, 0), out = [];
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
const AREA_TOL = 0.002, LEN_TOL = 1e-3; // area: 0.2% (the drawing's curves are flattened); lengths: 1/1000"

/**
 * Each piece { name, paths, flatArea, lengths } rebuilt in OpenCascade: a valid closed face (BRepCheck), its area within
 * 0.2% of the drawing's, and every edge as long as FreeSewing measured it (`lengths`, one per path).
 * @returns {{ name, valid, area, areaOk, lengthsOk }[]}
 */
export function occtCheck(oc, pieces) {
  return pieces.map(({ name, paths, flatArea, lengths }) => {
    const wire = new oc.BRepBuilderAPI_MakeWire();
    let lengthsOk = true;
    paths.forEach((d, i) => {
      let len = 0;
      for (const e of edgesOf(oc, d)) {
        wire.Add(e);
        const g = new oc.GProp_GProps(); oc.BRepGProp.LinearProperties(e, g, false, false); len += g.Mass();
      }
      if (Math.abs(len - lengths[i]) > LEN_TOL) lengthsOk = false;
    });
    const made = wire.IsDone() && new oc.BRepBuilderAPI_MakeFace(wire.Wire(), true);
    if (!made?.IsDone()) return { name, valid: false, area: 0, areaOk: false, lengthsOk };
    const face = made.Face(), g = new oc.GProp_GProps();
    oc.BRepGProp.SurfaceProperties(face, g, false, false);
    const area = Math.abs(g.Mass());
    return { name, valid: new oc.BRepCheck_Analyzer(face, true, false).IsValid(), area, areaOk: Math.abs(area - flatArea) / flatArea < AREA_TOL, lengthsOk };
  });
}

/** ezdxf's audit of a DXF text: { version, errors, fixes, blocks, layers }. */
export function dxfAudit(py, text) {
  py.FS.writeFile('/check.dxf', new TextEncoder().encode(text));
  return JSON.parse(py.runPython(`
import json, ezdxf
d = ezdxf.readfile('/check.dxf'); a = d.audit()
pieces = [b for b in d.blocks if not b.name.startswith('*')]
json.dumps({'version': d.dxfversion, 'errors': len(a.errors), 'fixes': len(a.fixes), 'blocks': [b.name for b in pieces],
            'layers': sorted({e.dxf.layer for b in pieces for e in b})})`));
}

const AAMA_LAYERS = ['1', '6', '7', '8', '14', '15'];
/** Lines for the app, each { ok, text }. */
export function cadReport({ occt, dxf }) {
  const lines = occt.map((r) => ({
    ok: r.valid && r.areaOk && r.lengthsOk,
    text: `OpenCascade, ${r.name}: ${r.valid ? 'valid CAD face' : 'not a valid face'}, ${r.area.toFixed(2)} sq in${r.areaOk ? '' : ' (differs from the drawing)'}, edge lengths ${r.lengthsOk ? 'agree' : 'differ'}.`,
  }));
  const okDxf = dxf.version === 'AC1009' && !dxf.errors && !dxf.fixes && dxf.layers.every((l) => AAMA_LAYERS.includes(l));
  lines.push({ ok: okDxf, text: `ezdxf: DXF ${dxf.version === 'AC1009' ? 'R12 (as DXF-AAMA requires)' : dxf.version}, ${dxf.errors} errors, ${dxf.fixes} fixes, ${dxf.blocks.length} pieces, layers ${dxf.layers.join(', ')}.` });
  return lines;
}
