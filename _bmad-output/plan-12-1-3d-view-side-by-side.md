---
title: 'The 3D view loads side by side'
type: refactor
ticket: '12-1-3d-view-side-by-side'
created: '2027-01-02'
status: in-progress
baseline_revision: 'c47d630fea6100109251a872ebd08c4ccf4ba445'
route: 'oneshot'
route_source: 'pinned'
risk: 'medium'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['openspec/changes/3d-view-side-by-side/specs/fitting-3d/spec.md', 'openspec/specs/fitting-3d/spec.md', 'docs/architecture.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The owner asked to "improve performance" after everything else. The first 3D view is so slow that GitHub's time limit for it is met by chance: a push that changed only notes failed with 8,146 ms of 8,000, and any release can be held up by it.

**Approach:** Everything the first view needs loads side by side, the body's file once; the face's expression shapes are prepared with the first expression. The limit stays 8 s and counts until the picture is drawn. What is drawn does not change.

</frozen-after-approval>

## Code Map

- `js/app.js` -- `open3D` starts everything at once; `personBytes`, `personFiles`, `draper`
- `js/drapeworker.js` -- is given the body's file in its first message
- `js/avatar.js` -- `floats`: plain loops in place of `Float32Array.from` with a function
- `js/view3d.js` -- `expression` prepares the shapes; nothing is worked out to cull a person who is always in view
- `tests/drape.test.mjs`, `tests/e2e/run.mjs`, `tests/perf/browser.mjs` -- the checks

## Implementation Notes

- Ships with stories 11.7 and 11.8 as 1.57.0.
- Measured on this machine, first view on the published build: 10.8 s before, 4.9 to 5.1 s after; the first picture's own work 1.9 s before, 1.0 s after.
- The shaped body and the cloth were compared by checksum with 1.56.0: the same.
- Of several failures at once the first one is said; before, three.js was always tried first.

## Verification

**Commands:**
- `node --test tests/drape.test.mjs tests/arkit.test.mjs tests/facefit.test.mjs` -- expected: all pass
- `E2E_PART=iphone node tests/e2e/run.mjs` -- expected: 0 failed
- `npm run perf` -- expected: 0 over budget
