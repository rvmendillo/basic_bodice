# Story 9.6: The styles library in the native app

Status: review

## Story
As someone using the native app, I want every style the web app drafts (46 styles: skirts, bodices, blazers, sleeves, collars), drafted the same way in Swift, so the native app is a full pattern maker.

The user chose "Full Swift port" over running the web code in JavaScriptCore.

## Acceptance Criteria
1. `BodiceKit/Styles` ports `js/styles/{ops,draft,bodice,skirts,skirts2,blazer,sleeves,collars}.js`: the same moves, the same pieces (outline, edge kinds, cut, darts, notches, lines, sewing allowances), the same steps and allowances.
2. Golden files from the web engine (`scripts/ios-golden.mjs` → `styles-*.json`): every style at sizes 8 and 16, with and without seam allowance. They match to 1e-9".
3. A style's own measurements (floor length, godet notch, riser, blazer length, sleeve and collar sizes) are kept with the profile. They are optional, so older profiles still open.
4. App: a style picker (families, then styles, with "From the class notes" or "Standard practice"), the style's own fields on Measure, the style's steps, the pattern of its pieces, and its exports (PDF, PNG, DXF-AAMA).
5. Portrait and landscape; CI `ios` green.

## Tasks (slices)
- [x] 9.6a: `Ops.swift`, `Measurements.extra`, the skirt styles of `skirts.js`, and their goldens
- [x] 9.6b: the skirt styles of `skirts2.js`, and their goldens
- [x] 9.6c: bodice, blazer, sleeve and collar styles, and their goldens (`Geometry.exactLength`: FreeSewing and bezier-js lengths)
- [x] 9.6d: the picker, fields, steps, pattern and exports for styles in the app (outlines and DXF against the web); UI-test screenshots in CI; Face ID changed message; native 1.2.0
