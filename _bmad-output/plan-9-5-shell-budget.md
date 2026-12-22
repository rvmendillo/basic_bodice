---
title: 'App shell back under 320 KB: load feature code on first use'
type: refactor
ticket: '9-5-shell-budget'
created: '2026-12-21'
status: draft
route: full
risk: medium
context: ['docs/stories/9-5-shell-budget.md', 'tests/perf/budgets.test.mjs', 'sw.js', 'js/offline.js', 'js/app.js', 'js/styles/index.js']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
Traces: Story 9.5 AC1–AC4.
The CI fails because the shell is 359 KB against a 320 KB budget. Bring the shell under budget by lazy-loading feature-only code, and keep the budget where it is.

## Boundaries & Constraints
**Always:**
- Behaviour stays identical.
- Lazily loaded files are in `OFFLINE_FILES` (`js/offline.js`), so "Download everything" caches them.
- The service worker runtime-caches them on first fetch.
- 100% lines and functions.

**Never:**
- Raise the 320 KB budget.
- Touch the vault, the notes file, `ios/`, or the auth logic.

</frozen-after-approval>

## Code Map
- Measure first:
  1. `node scripts/build-pages.mjs`.
  2. Gzip each file in the sw.js `ASSETS` list and rank them.
- `js/styles/index.js`:
  - Split the picker metadata (`STYLES` id, name, family, fields, fromNotes) from the drafting code.
  - `draftStyle` becomes async through a loader that imports the family module on demand.
  - Callers (app, drape worker, thumbnails) await it.
- `js/app.js`: import comic and comic-art on demand when Comic is toggled.
- `sw.js`: remove the lazy files from `ASSETS`.
- `js/offline.js`: add them to `OFFLINE_FILES`.
- Tests:
  - Unit tests that called `draftStyle` synchronously: await it.
  - e2e: the existing flows cover loading. Add one offline check that a style and the comic work offline after "Download everything".
  - Budget: set the notes limit to 34 MB.

## Verification
- `npm run check` exits 0 with 100%.
- `node --test tests/perf/budgets.test.mjs` passes.
- `npm run e2e:pages` passes.
