## Why
User requests: "implement these features and add to notes", "ui needs to handle lots of skirt types", "check ui ux if needs improvement". Story 8.1; Spec Kit feature `specs/003-style-library`. Constitution: II, III, IV.

## What Changes
- A style library with a picker (families, search, live drawings).
- Skirt styles from the notes: one front dart, A-line (semi, medium, full), pencil, yoke, panel, godet, wrap.
- Pieces with per-edge allowances from the notes; exports and checks per piece.
- Pattern labels get a third ring of positions.

## Impact
js/styles/* (new), js/draw.js, js/dxf.js, js/geometry.js, js/app.js, js/profiles.js, index.html, css, sw.js, js/offline.js, tests, docs.
