---
title: 'Basic Skirt Block and Waist Band'
type: feature
ticket: '4-6-skirt-block'
created: '2026-12-13'
status: done
baseline_revision: 'e711f7ce19479e68d9263f5b1019a2600d3e1a7e'
route: full
route_source: auto
risk: medium
review: quick
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: [docs/stories/4-6-skirt-block.md, CLAUDE.md]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The app drafts only the bodice block. The class notes (Size 8) add a Basic Skirt Block (steps 1-12) and a Waist Band, which users cannot draft today.

**Approach:** Add a Bodice | Skirt garment choice per profile. A new `js/skirt.js` computes the skirt and band in the same result shape as `compute()`. `buildOps`/`pieceOutlines` draw it, so steps, step-by-step, line lengths, cutting and every export work unchanged.

Success signal: for Size 8 the steps show ½ hip 19 2/8, ¼ hip 9 5/8, BSS 8 2/8, FSS 8 4/8, 1st front dart 3 4/8 and band 29 6/8 × 3, and the pattern draws back, front and band.

## Boundaries & Constraints

**Always:** Follow the notes' steps and values exactly (see story AC3-AC4). Keep the bodice output byte-identical. Profiles without `garment` stay bodice. Keep portrait/landscape support.

**Never:** Change bodice math. Add a build step or dependency. The "For sale" print is story 4-7, not this one.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC3 | Size 8 skirt | waist 28, hip 37 4/8, BD 7, WHL 8 4/8, SL 22 | values as in Intent; CB out 2/8, front side seam in 2/8, waists raised/lowered 2/8 | none |
| AC3 | Pattern 2 skirt | one front dart | FSS = ¼ waist + 6/8; one dart at ½ BD | none |
| AC4 | Band | waist 28 | 29 6/8 × 3; notches at 4/8, 1 2/8, 29 2/8 | none |
| AC1 | Bad input | skirt length 0 | error message shown, no result | existing error path |
| AC1 | Old profile | no garment key | bodice | sanitize default |

</frozen-after-approval>

## Code Map

- `js/calc.js` -- `compute()` (bodice, untouched); add `skirtLength: 22` to DEFAULTS, `['skirtLength','Skirt Length']` to FIELDS; export `SKIRT_KEYS`; reuse `roundTo`, `fmt`, `GAP`, `SEAMS`, `P`.
- `js/skirt.js` (new) -- `computeSkirt(m, opt)` returns `{garment:'skirt', table, steps, pts, darts, summary, den, pattern, removeSecondDart, curves, seam, gap, width, top, bottom}`.
- `js/draw.js` -- `buildOps`: helpers stay; bodice body wrapped in `if (c.garment !== 'skirt')`, else skirt body; lengths block shared. `pieceOutlines`: skirt branch (back, front, band). `hipCurve` reused.
- `js/app.js` -- `state.garment`; `#seg-garment`; `update()` calls `computeSkirt` for skirt; `buildFields` hides non-skirt fields; hide `#seg-pattern` row? no (Pattern applies); hide curves armhole/neck rows; `title()`/`slug()` name the garment; renderTable handles skirt table; steps text export.
- `js/profiles.js` -- sanitize `garment`, share link `g`.
- `index.html` -- `#seg-garment` segmented control at top of Measure.
- `tests/calc.test.mjs`, `tests/e2e/run.mjs` -- skirt tests.

## Tasks & Acceptance

**Execution:**
- [x] `js/calc.js` -- skirtLength field + exports -- shared fields
- [x] `js/skirt.js` -- computeSkirt with steps 1-12, WB1-WB3, C -- the math
- [x] `js/draw.js` -- skirt ops + outlines -- drawing/exports
- [x] `js/app.js`, `js/profiles.js`, `index.html` -- garment selector, persistence, field visibility -- UI
- [x] `tests/*` -- unit for matrix rows, e2e skirt flow -- proof

**Acceptance Criteria:**
- AC1: WHEN the user picks Skirt, the system shall show only skirt fields and save the choice in the profile and share link.
- AC5: WHEN Skirt is chosen, the Pattern view and all exports shall show back (Cut 2), front (Cut 1 on fold) and waist band (Cut 1) with seam allowance when set.

## Implementation Notes

- `compute()` validates `BODICE_FIELDS` (FIELDS minus skirtLength), so bodice output is unchanged (sha256 of compute + buildOps per step + SVG identical to baseline for patterns 1/2, seam 0 and 5/8).
- `buildOps`: skirt branch returns early via `skirtOps()`; the line-lengths block moved into `addLengths()` (same code), bodice body not re-indented.
- Waist band outline has no added seam allowance: its 2/8 lines are already in the 3" width (notes). Back/front get the allowance; front CF fold gets none.
- Share links: `g=skirt` only for skirt; links without `skirtLength` still decode (default 22). `sw.js` precaches `js/skirt.js`.
- Export file names: `skirt-...` prefix for the skirt; bodice names unchanged.

## Plan Change Log

## Review Triage Log

## Design Notes

Coordinates as bodice: inches, y up, waist y=0, hem y=-SL. Front points shifted +GAP. Band drawn below the hem (top at hem-2.5). Waist curves: back from raised BSS (y+2/8) to dart r, dart l to lowered NCB (y-2/8), dart tops on the straight line between; front from raised FSS to 1st dart, dart tops interpolated, 1st dart to CF at y=0.

## Verification

**Commands:**
- `npm test` -- expected: all pass incl. skirt
- `node tests/e2e/run.mjs` -- expected: 0 failed
- `npx eslint js tests scripts` -- expected: clean
