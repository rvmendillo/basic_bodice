---
title: 'Every style in 3D'
type: feature
ticket: '8-6-styles-3d'
created: '2026-12-21'
status: draft
route: full
risk: high
context: ['docs/stories/8-6-styles-3d.md', 'openspec/changes/add-styles-3d/specs/fitting-3d/spec.md', '.specify/memory/constitution.md', 'js/drape.js', 'js/drapeworker.js', 'js/view3d.js', 'js/styles/index.js', 'js/styles/skirts.js', 'js/styles/ops.js']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
**Traces:** Story 8.6 AC1–AC6; OpenSpec add-styles-3d.
Drape every style's own pieces in the 3D view.

## Boundaries & Constraints
**Always:**
- 100% lines and functions coverage.
- Draping runs in the worker.
- The basic blocks drape exactly as today (regression test: same vertex count, and seams in the same places).
- Generic code is driven by edge kinds, not one branch per style id.

**Never:**
- Touch the face files, the vault and comic, the update check, or the style drafting numbers.
- Drop the perf budget by more than ×1.5.

## I/O Matrix
| ID | Scenario | Expected |
|----|----------|----------|
| AC3a | skirt / circle / pleat styles | hung from the waist band line; seams closed |
| AC3b | bodice 2–5, blazers | hung from the shoulders; panels sewn panel↔panel |
| AC3c | sleeve styles | basic bodice + sleeve set into the armhole; sleeve seam closed |
| AC3d | collar styles | basic bodice + collar sewn along the neckline |
| AC4 | drape throws or the check fails | status "This style can't be shown in 3D yet: <reason>", previous view kept |

</frozen-after-approval>

## Code Map
- `js/drape.js`:
  - `garmentOf(c)` returns `{pieces:[{name, outline, runs, holes, centre, side}], seams}` and today handles only the bodice and skirt blocks.
  - Add `styleGarment(c)`. `c.pieces` come from `draftStyle`, each `{name, pts, kinds, cut, ...}`, where `kinds[i]` is the edge kind of the edge from pts[i] to pts[i+1].
  - Split each outline into runs at the edges where the kind changes. Pair runs of the same sewn kind between pieces (side, panel, shoulder, cb when cut 2, front with front). Order the pieces around the body from CF to CB by their x position.
  - Cut 2 pieces are mirrored, as `drape()` already does for the back. Fold edges (kind 'fold', or a cut on the fold) are opened by mirroring about the fold line.
  - Use `counts()` so paired runs get equal point counts, and `dartHoles` for the darts left in pieces.
  - The existing `drape()` placement handles back, front and band. Extend the placement so pieces wrap around the torso by angle in their CF to CB order, set at waist height (skirt family) or shoulder height (bodice and blazer).
  - Circle skirts and flounces: place the waist edge as a ring at the waist.
  - Sleeves: a tube around the arm (`body.arm` marks the arm vertices), with the crown sewn to the basic bodice armhole runs.
  - Collars: along the neckline runs of the basic bodice.
  - Keep `garmentOf` for the basic blocks unchanged.
- `js/drapeworker.js`: receive the style id; `draftStyle(id, m, opts)`, then `drape`.
- `js/app.js` ~588: remove the "not available yet" note; pass `state.style`; show the AC4 status on an error.
- `js/view3d.js`: no change expected.
- Tests:
  - `tests/drape.test.mjs` (or a new `tests/drape-styles.test.mjs`): for every style in `STYLES` at Size 8, with fewer steps so it runs fast, check AC5. Seam gap: compare the paired run points after draping, max under 0.01 m. Outside: median `bodyField` sdf ≥ 0. No NaN.
  - The regression test for the basic blocks.
  - e2e: open 3D with one style per family and expect no "not available" text and a garment mesh.
  - `perf`: add one complex style (mermaid) to the budget run.
- Version 1.32.0 (`js/version.js`, `package.json`, `sw.js`, the e2e About check). Update CHANGELOG and the user guide.

## Verification
- `npm run check`: exit 0, 100%.
- `npm run perf`: within budget.

## Implementation Notes
- **New module `js/drapestyle.js`** (deviation): the style drape (`drapeStyle`, `prepare`, `tiersOf`) lives in its own file instead of `js/drape.js`, so the blocks' path stays untouched. `js/drape.js` only had its settle loop and constraint builders extracted (`clothOf`, `tethersOf`, `settle`, `finish`, `torsoCentre` exported), in the same order: a hash of the blocks' drape at 40 steps is identical before and after; `stats.median` added. The new file is in `sw.js`.
- **Generic by edge kind:** runs split where the kind changes; seam kinds next to each other (side, panel, cb, fold, front, crotch, cf) form one seam line; free kinds (hem, waist, neck, armhole, shoulder, collar, lapel, yoke) are not side seams. Pieces are grouped in tiers (shoulder, waist, attached, neck, arm, godet) by kinds, ordered CB to CF by x, repeated by their cut count (cut 4 → 2 per half). Left/right seams are the ones next to the ends of the piece's reference run (waist, hem, neck, armhole). No branch per style id.
- **Kind data quirks handled generically:** zero-length edges dropped; a short seam between two runs of the same free kind (a dart remnant in a waist, < 1.5") joins them; a dart whose legs end on the outline gets its mouth marked 'mouth' (zero length round the waist ring, so the dart closes).
- **Additions beyond the plan, found by draping:** `cf` is sewn to the other front (a blazer buttoned at CF), otherwise open blazers slid off the shoulders; a shawl collar (collar cut with the front) is sewn to the back neck and to its other half at CB; shoulder seams are tacked onto the body once sewn (`settle` option `tacks`), skirt waists pinned to a ring round the body (`pins`) with long-range anchors (`anchors`) so a long skirt's weight cannot stretch its top; a final stitch pass pulls sewn points together. All new `settle` options default to empty, so the blocks are unchanged.
- **Tiers not decided by kind alone:** a later waist group is a second layer when its cut says "lining" (bubble skirt), otherwise it hangs from the hem above (flounce); the flounces' waist arcs are shorter than the skirt hem, so they are sewn by fraction round the ring.
- **Culottes:** the inseam is a run of its own, sewn back to front; CB, crotch and CF to the other half. **Wrap skirt:** the two "Cut 1" fronts go one on each half, not sewn at CF.
- **Perf:** a garment's mesh spacing grows so it has about 1200 points at most (the ball, circle and bubble skirts), keeping every style near the block's drape time in Node (worst about ×1.5). `npm run perf` adds the mermaid skirt in the browser with budget 12000 ms (the bodice's 8000 ms ×1.5).
- **App:** the worker gets `style`; a drafted style that throws, or fails the AC5 checks, posts `{ styleError }` and the app shows "This style can't be shown in 3D yet: <reason>" without replacing the view. `window.__bodice.shown3d()` (piece names in the view) added for the e2e check.
- **Version tests:** the e2e update-check messages carry the version number, so they were bumped with the About check (the update check code is untouched).
- **Styles passing the 3D checks at Size 8:** all 46 (at the app's 220 steps and the test's 60).
- **Adversarial pass (lens-adversarial) fixed:** a dart counted as "on the outline" only when its two ends are neighbouring outline points; a collar with no bodice to sit on, or more godets than seams, is refused with a message (worker: styleError) instead of being dropped or crashing; the worker clamps a test-only `steps` to 1–220; a shoulder tack is lowered at most 5 cm (a shoulder wider than the body's stays where it was sewn); `slit`/`slitRun` simplified (no unreachable fallbacks).
- **Gate:** `npm run check` in this tree fails only at `tests/offline.test.mjs` (download size 96 MB vs `OFFLINE_MB` 69): `notes/notes.enc.json` is being rewritten by the sealing script (36 MB; HEAD's is 15 MB and already gives 76 MB, so HEAD fails the same test). Not touched. In a copy of this tree with HEAD's notes file and `OFFLINE_MB` set to 76, `npm run check` exits 0: lint clean, 284 unit tests, 532 e2e checks, 100% lines and functions. `npm run perf`: the Node download-size test fails on the app shell (357 KB vs 320 KB budget; HEAD alone is 348 KB, this change adds 9 KB with js/drapestyle.js); the browser budgets all pass (bodice 3D 6408 ms of 8000; mermaid style 2103 ms of 12000).

## Review Triage Log

**bmad-code-review (thorough: blind-hunter, edge-case-hunter, verification-gap, intent-alignment; constitution)**

- **Blocks unchanged — confirmed.** HEAD's js/drape.js and this one give byte-identical positions, indices and seams for the basic bodice and skirt at the app's 220 steps (the refactor into `clothOf`/`tethersOf`/`settle`/`finish` only adds `median` to the stats; `pins`/`tacks`/`anchors` are empty for a block).
- **Fixed (verification-gap):** the "blocks drape exactly as before" test ran 1 step, so it could not see a change in the shared solver. It now also checks the settled cloth after 40 steps (sewing and hanging) against HEAD's values.
- **Fixed (blind-hunter, doc/code mismatch):** `shoulderTop` said "its top if it has none", but returns -Infinity (so a princess side panel is left out of the max). Comment corrected; behaviour kept.
- **Dismissed (intent-alignment):** a style error keeps the previous 3D view with the message — AC4 asks for a clear message and never a broken mesh; the e2e checks it.
- **Dismissed (edge-case-hunter):** a malformed style that hits a null run (e.g. no hem on a shoulder piece) throws inside `drapeStyle`; the worker turns any throw into `styleError`, so it is said, not shown. All 46 library styles pass the AC5 checks.
- **Deferred (pre-existing):** a worker reply for an earlier style can arrive after the style is changed (open3D has no request id); unchanged by this story.
