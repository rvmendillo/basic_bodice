---
title: 'UI/UX polish'
type: feature
ticket: '5-1-ux-polish'
created: '2026-12-13'
status: in-progress
baseline_revision: '8b68dd5bd2fd91caafe5c0577f30875c2e1e0e6a'
route: full
route_source: auto
risk: medium
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: [docs/stories/5-1-ux-polish.md, CLAUDE.md]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The pattern canvas is small with no fullscreen; Measure is one long page with the garment choice buried and advanced settings mixed in; Steps has no way to continue where you left off; the brand card says Bodice for a skirt.

**Approach:** UI-only changes in index.html, css/styles.css and js/app.js following story 5.1 AC1-AC6. No change to calc, draw, pdf output.

Success signal: e2e covers each AC and axe is clean; screenshots in portrait/landscape, light/dark look right.

## Boundaries & Constraints

**Always:** Keep every existing element id the tests and store script use (#seg-garment, #seg-pattern, #seg-seam, #step-select, #step-next, #step-prev, #zoom-in, #zoom-out, #opt-*, #ex-*, .tab[data-view], #btn-profiles, #fields, #curves, #btn-curves-reset, #btn-reset, #mtable). Keep the CSP: no inline style attributes in markup, no inline scripts; set styles via JS properties or classes. iOS look. Portrait + landscape (CLAUDE.md).

**Never:** Change js/calc.js, js/skirt.js, js/draw.js, js/pdf.js output. Add dependencies or a build step.

</frozen-after-approval>

## Code Map

- index.html -- views: #view-measure (brand card, groups), #view-steps (#steps-list rendered by renderSteps), #view-pattern (stepper, .canvas-wrap #pattern-canvas, .zoom), #view-export.
- js/app.js -- renderSteps (tick(), state.done), renderPattern/setZoom/stepBy/setStep, segmented(), toast(), save() prefs, status(), bindExports guard(), showView, syncGarment, buildFields/buildCurves.
- js/profiles.js -- DEFAULT_PREFS / sanitize prefs: add advancedOpen bool.
- css/styles.css -- .group, .segmented, .canvas-wrap, landscape media queries, dark mode vars.
- tests/e2e/run.mjs -- add checks; tests/profiles.test.mjs prefs deepEqual needs the new pref.
- scripts/store-assets.mjs -- uses #curves scrollIntoView, #seg-pattern etc.: open Advanced before the curves shot.

## Tasks & Acceptance

**Execution:**
- [ ] index.html / css/styles.css / js/app.js -- AC1-AC5
- [ ] js/profiles.js -- advancedOpen pref
- [ ] tests -- e2e per AC, prefs test
- [ ] scripts/store-assets.mjs -- open Advanced for curves shot

**Acceptance Criteria:** see story 5.1 AC1-AC6.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm test` -- all pass
- `node tests/e2e/run.mjs` -- 0 failed
- `npx eslint js tests scripts` -- clean
- Screenshot iPhone portrait/landscape and iPad, light/dark, of Measure, Steps, Pattern (fit + fullscreen) and view them.
