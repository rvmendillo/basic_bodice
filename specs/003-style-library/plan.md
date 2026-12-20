# Implementation Plan: Style library

## Technical context
Static ES modules. `js/styles/ops.js` (pure operations), `js/styles/skirts.js` (skirt styles from the block),
`js/styles/index.js` (registry, layout, draft). `js/draw.js`, `js/dxf.js`, `js/geometry.js` read `c.pieces`.

## Constitution Check (1.2.0)
- I (class notes private): the drafting rules are public as before; the notes' text stays sealed. PASS
- II (100% tests): new modules unit-tested; picker e2e. PASS
- III (class-notes accuracy): steps and allowances from the notes; standard-practice parts marked. PASS
- IV (phone, offline, orientations): the picker is responsive; new modules precached. PASS
- V (OWASP): no new inputs beyond a search box and a style id checked against the registry. PASS
- VI (face photo stays on the phone): not touched. PASS

## Design
A drafted style is the block's result plus `style`, `pieces` (laid out below the block) and `firstStyleStep`; steps
are the block's (without cutting), the style's, then cutting. Releases: 1.27 framework + skirts I; 1.28 skirts II;
1.29 bodice, blazer, sleeves, collars.
