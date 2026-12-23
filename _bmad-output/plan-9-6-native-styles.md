---
title: 'The styles library in the native app (Swift port)'
type: feature
ticket: '9-6-native-styles'
created: '2026-12-22'
status: in-progress
baseline_revision: 'f21abadf8ec3c80f6d1298008dc0fc02481460cb'
route: full
route_source: auto
risk: medium
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['docs/stories/9-6-native-styles.md', 'openspec/changes/add-native-styles/proposal.md', 'ios/BodiceKit/Tests/BodiceKitTests/GoldenTests.swift']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.6 AC1–AC5; OpenSpec add-native-styles (native-ios: Native styles equal to the web; A style's own measurements are kept).

**Problem:** The native app drafts only the two blocks. The user wants all features ("all") and chose "Full Swift port".

**Approach:** A line-for-line port of `js/styles/*` to `BodiceKit/Styles`, in the same operation order, so goldens from the web engine match to 1e-9". It goes in slices (9.6a–d), each verified by CI `ios`. Success signal: every style's golden matches; the app drafts and exports any style.

## Boundaries & Constraints

**Always:**
- The same operation order as the JS (bit-for-bit is not needed; 1e-9" is).
- Goldens made by the web engine, never edited by hand.
- `Measurements.extra` is optional, so older profiles decode.

**Never:**
- Changing the web engine to suit the port.
- JavaScriptCore (the user's choice).
- The layouts (9.7) or 3D (9.8) here.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC2 | Each style | sizes 8 and 16, seam 0 and 5/8 | pieces, steps, allowances equal to the golden | — |
| AC2 | A style that cannot be drafted | for example, a godet notch below the hem | the same error message as the web | DraftError |
| AC3 | Older profile | JSON without `extra` | opens; style fields at their defaults | — |

</frozen-after-approval>

## Code Map

- `js/styles/ops.js` → `Styles/Ops.swift`:
  - geometry: rotate, angleBetween, spreadAngle, area, clip, dedupe, atX, atCurve, splitAtX, pivot, closeDart, hemIndexes, trueHem, shift, mirrorX, bounds, polyLen, arc, pathBetween, smooth;
  - tagged outlines (TPt): tag, turnT, dedupeT, runs, untag, nearestIndex, withVertex, sideOf;
  - meet, crossPolyline, pointAlong, toward, midP, squareOff.
- `js/styles/skirts.js` → `Styles/Skirts.swift`: blockPieces (uses `Skirt.computeSkirt` and the points CBHemN, sideHem, sideHip, BSSr, NCBl, CBHn, CFW, CFHem, sideHemF, sideHipF, FSSr, CBH, CBHem; the darts back, front1, front2), edgeKinds, extractDarts, piece, oneDartFront, aline, hemRun, flare, pencil, yoke, panels, godet, wrap, draftSkirtStyle, styleMeasures.
- `js/styles/draft.js` → `Styles/Draft.swift`: STYLES, layOut, draftStyle (the base's steps merged, width and bottom).
- `Model.swift` -- `Measurements.extra` (optional) and `value(_:)`.
- `scripts/ios-golden.mjs` -- `styles-skirts.json` and later files; `GoldenTests.swift` -- the style golden test.

## Tasks & Acceptance

**Execution:**
- [x] 9.6a: Ops.swift, Skirts.swift, Draft.swift (skirt styles), Measurements.extra, goldens, test
- [x] 9.6b: Skirts2.swift and goldens
- [x] 9.6c: Bodice/Blazer/Sleeves/Collars.swift and goldens
- [x] 9.6d: app picker, fields, steps, pattern, exports; 1.2.0

**Acceptance Criteria:**
- WHEN a golden differs by more than 1e-9", the test shall name the style, size and path.

## Implementation Notes

The subagents are unavailable until Dec 25, so the work is implemented directly. There is no Swift toolchain in the container, so CI `ios` (macos-26-intel) is the compiler.

## Verification

**Commands:**
- `node scripts/ios-golden.mjs` -- expected: goldens written; CI's golden step finds them current
- CI `ios` -- expected: `swift test` (the style goldens included), archive

## Review Triage Log (inline adversarial and edge-case lenses; subagents unavailable until 25 Dec)
| # | Finding | Severity | Decision |
|---|---|---|---|
| 1 | `DraftError(message:)` label (9.6a CI) | high | Fixed: `DraftError("…")`. |
| 2 | JS `Math.min/max` of no values is ±Infinity; Swift `min()!` crashed (trumpet, 9.6b CI) | high | Fixed everywhere in the styles: `?? ±.infinity`. |
| 3 | Lengths of curves (sleeve armhole, collar neckline) must match FreeSewing | high | `Geometry.exactLength` ports bezier-js's 24-point Legendre-Gauss and FreeSewing's Path.length order; goldens prove 1e-9. |
| 4 | `Garment.blazer` added: exhaustive switches or `allCases` use would break | medium | Checked: only `== .skirt` comparisons and explicit picker tags; profiles save `.bodice` for a blazer style. |
| 5 | JS `sort` is stable; Swift `sorted` is not | medium | The under sleeve sorts with an index tie-break. |
| 6 | Profile saved before 1.2.0 has no style | medium | `Profile.style` is optional; the garment's block is chosen. |
| 7 | A changed Face ID showed "cancelled or not recognised" | low | The enrolment fingerprint at registration is compared before Face ID; the Notes tab says to register again. |
| 8 | Step ids may repeat between a block and a style (Identifiable by `n`) | low | Steps list by position. |

Status: built (CI `ios` green for 9.6a–d, run 51272598170: goldens, swift test, IPA, UI screenshots in both orientations).
