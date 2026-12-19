## Why
User request: "i want clo3d and style3d if possible". Those desktop apps cannot run inside the PWA, but both import DXF-AAMA pattern files, so the user can sew and drape the drafted block there. Constitution: II, III.

## What Changes
- New export: For CLO3D / Style3D (DXF-AAMA), one block per piece in inches, with cut line, seam line, grainline, notches and piece names
- New pure module js/dxf.js

## Impact
js/dxf.js (new), js/app.js, index.html, docs/user-guide.md, tests.
