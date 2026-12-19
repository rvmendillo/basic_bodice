## Why
User requests: "add geometry checking for dressmaking patterns", "use a pattern library or framework best suited", "a more reputable or popular in the industry" (answer: add all for holistic validation), "why test only?". Constitution: II (100% coverage), III (class-notes accuracy), IV (phone, offline), V (OWASP: vendored, hash-pinned code).

## What Changes
- Quick check on every pattern, under the drawing (js/geometry.js): FreeSewing core (exact Bezier lengths, edge crossings), JSTS (OGC validity, area) and Clipper2 (seam allowance surrounds the piece and is no wider than set). Errors (cannot cut) and warnings (true the seam or dart legs within 1/8").
- Full CAD check, on demand in the app (Pattern tab), in a Web Worker: OpenCascade rebuilds every piece as an exact CAD face; ezdxf (in Pyodide) audits the exported DXF. Downloaded only when asked, then kept offline.
- The same checks run in the test gate.

## Impact
js/geometry.js, js/cad.js, js/cadworker.js (new), js/draw.js (edge paths), js/app.js, index.html, sw.js, vendor/{freesewing,clipper2,jsts,opencascade,pyodide}, tests, docs.
