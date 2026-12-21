---
title: 'Native iOS app, first release (Swift rewrite: bodice and skirt blocks)'
type: feature
ticket: '9-1-native-ios-app'
created: '2026-12-20'
status: in-progress
baseline_revision: 'cde60c414d79f16cf6aae13f8b137f5d1eb6b46e'
route: full
route_source: pinned
risk: medium
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['docs/stories/9-1-native-ios-app.md', 'specs/004-native-ios/spec.md', 'specs/004-native-ios/plan.md', 'openspec/changes/add-native-ios-app/proposal.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.1 AC1–AC6; Spec Kit 004 FR-001..FR-004, SC-001, SC-002; OpenSpec add-native-ios-app.

**Problem:** The app exists only as a PWA. The user chose a full Swift rewrite for a native iOS app in this repository.

**Approach:** A Swift package `BodiceKit` ports `js/calc.js` (bodice) and `js/skirt.js` (skirt) line by line and is proven equal by golden JSON files that the web engine writes. A SwiftUI app shows Measure, Steps, Pattern and Export. GitHub Actions on macOS runs the tests and builds an unsigned IPA. Success signal: the golden tests pass on CI and an IPA artifact is produced.

## Boundaries & Constraints

**Always:**
- Results must equal the web engine to 1e-9" (constitution III).
- No network.
- Profiles are stored with complete file protection.
- Portrait and landscape; iPhone and iPad.
- Use the notes' fractions.

**Never:**
- No web view.
- No style library, 3D, face match or notes in this release (later stories).
- No signing secrets in the repository.
- No changes to the web engine except to export golden files.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| FR-001 | Golden bodice | 5 sizes × pattern 1/2 | every point and step value equal to the JS output | test fails on any difference > 1e-9 |
| FR-001 | Golden skirt | 5 sizes × pattern 1/2 | equal points, darts, band, steps | as above |
| FR-002 | Fractions | "35 4/8", "35.5", "90 cm", "4/8", "35½" | the same inches as parseInches; fmt as JS | invalid → nil, field shows invalid |
| FR-001 | Bad measures | waist 0, whl ≥ skirt length | the same error message as JS | shown under the form |

</frozen-after-approval>

## Code Map

- `js/calc.js` -- the bodice engine to port: `fmt`, `parseInches`, `roundTo`, `compute(m, opt)` (steps, `pts`, `darts`, `stages`, `table`, `summary`). Read only.
- `js/skirt.js` -- the skirt engine to port: `computeSkirt`. Read only.
- `js/dxf.js`, `js/draw.js` `pieceOutlines` -- the DXF-AAMA layout and the outlines; the Swift DXF follows the same layers (1 cut, 6 mirror, 7 grain, 14 sew, 15 text).
- `scripts/ios-golden.mjs` -- new: writes `ios/BodiceKit/Tests/BodiceKitTests/Golden/*.json` from the JS engines.
- `ios/` -- new: `project.yml` (XcodeGen), `BodiceKit/` (Package.swift, Sources, Tests), `BodiceBlock/` (SwiftUI app).
- `.github/workflows/ios.yml` -- new macOS workflow; `ci.yml` is untouched.

## Tasks & Acceptance

**Execution:**
- [x] `scripts/ios-golden.mjs` -- write golden JSON (inputs, pts, darts, steps values, table) for 5 sizes × 2 patterns, bodice and skirt -- the oracle for the port
- [x] `ios/BodiceKit/Sources/BodiceKit/*.swift` -- Fractions, Measurements, Bodice (compute), Skirt (computeSkirt), DXF -- the native engine
- [x] `ios/BodiceKit/Tests/BodiceKitTests/*.swift` -- golden, fractions and error tests -- prove equality
- [x] `ios/BodiceBlock/*.swift` -- App, Store (profiles), MeasureView, StepsView, PatternView (Canvas), ExportView (PDF, PNG, DXF, share, print) -- the native UI
- [x] `ios/project.yml` -- XcodeGen app target and the package -- the reproducible project
- [x] `.github/workflows/ios.yml` -- swift test for BodiceKit; xcodegen and xcodebuild archive (no signing); IPA artifact -- builds on CI
- [x] `tests/ios.test.mjs` -- the golden files are current (regenerated output equals the committed files) -- keeps the web and iOS engines in step

**Acceptance Criteria:**
- WHEN CI runs, the BodiceKit tests shall pass, including the golden match for every size and pattern.
- WHEN CI runs, an unsigned `BodiceBlock.ipa` artifact shall be produced.
- WHEN the web engine changes its numbers, `npm test` shall fail until the golden files are regenerated.

## Implementation Notes

- Resumed 2026-12-21. Unreviewed WIP from the paused run is restored in `ios/BodiceKit` (Fractions, Bodice, Skirt, Outlines, DXF, Model + golden JSON) and `scripts/ios-golden.mjs`: review it against this plan, keep what is right, finish the rest. The web app has grown (styles, 3D, comic) since: they are out of scope for this first native release. No Swift toolchain in this container: CI on macOS is the test runner (`.github/workflows/ios.yml`).

- Versions (user: "use the latest iOS", 2026-12-21, from the actions/runner-images README): runner `macos-26` (arm64), Xcode 26.6 selected with `DEVELOPER_DIR` (iOS 26.5 SDK, Swift 6.2); deployment target iOS 26.0; Swift 6 language mode (`swift-tools-version:6.2`, `SWIFT_VERSION 6.0`); Observation (`@Observable`, `@Environment(Type.self)`, `@Bindable`), `NavigationStack`, `MagnifyGesture`, `ContentUnavailableView`. Xcode 27 is announced GA but is not yet on a hosted image's list, so 26.6 is the newest available. BodiceKit was verified locally with Swift 6.2.3 on Linux in Swift 6 mode.

## Plan Change Log

- 2026-12-21 (deviation): a Linux Swift 6.0.3 toolchain was downloaded to the session scratchpad, so `swift build` and `swift test` of BodiceKit ran locally (6 tests, all golden cases pass; a mutated golden value was confirmed to fail). The SwiftUI app (`ios/BodiceBlock`) cannot be compiled on Linux: it is first compiled by `.github/workflows/ios.yml` on macOS.
- 2026-12-21 (deviation): the app files are `BodiceBlockApp.swift` (App + tabs), `DraftModel.swift`, `ProfileStore.swift`, `MeasureView.swift`, `StepsView.swift`, `PatternView.swift`, `BlockDrawing.swift` (shared Canvas/PDF/PNG drawing), `Exporter.swift` and `ExportView.swift`; one profile is stored (a profile list is a later story). The tests file is `GoldenTests.swift`.
- 2026-12-21 (deviation): the golden files also carry outlines (with seam allowance) and the DXF text, compared exactly; `ios.yml` also re-checks that the golden files are current before `swift test`. The IPA has no app icon yet.

## Review Triage Log

## Design Notes

- Port by translating function by function, keeping the names (`compute` becomes `Bodice.compute`), so the reviewer can diff the logic side by side.
- Doubles, as in JS. Rounding helpers are identical.
- The golden format is `{ input, opt, pts: {name: [x, y]}, steps: [{n, values: [..]}], ... }`.
- The PDF is drawn with Core Graphics from the same outlines.

## Verification

**Commands:**
- `node scripts/ios-golden.mjs && node --test tests/ios.test.mjs` -- expected: the golden files are written and current
- `gh workflow run` / push -- expected: the ios.yml job is green and the IPA artifact is present
- `npm run check` -- expected: still 100% (the web is unchanged)

## Review Triage Log (d8594b7)

Lenses: bmad-review adversarial; bmad-code-review blind-hunter, edge-case-hunter, verification-gap, intent-alignment; constitution.

- FIXED: `actions/upload-artifact@v4` was a moving tag. Pinned to `ea165f8d65b6e75b540449e92b4886f43607fa02 # v4.6.2` (SHA from `git ls-remote`), like checkout and setup-node.
- DISMISSED (Swift 6 concurrency): `DraftModel` is `@MainActor @Observable` and is built in `App` (MainActor). `Exporter` is `@MainActor` and is called only from views. BodiceKit globals are `let` of Sendable types (String tuples, Double, Sendable structs). Key paths are computed, not stored statics.
- DISMISSED (API): `UIPrintInteractionController.present(animated:)` is ObjC-imported, so its Bool result is discardable. It is valid on iPad since iOS 10. `MagnifyGesture`, `ContentUnavailableView`, `@Bindable` and `onChange(of:)` with zero parameters are iOS 17+. The deployment target is 26.0.
- DISMISSED (CI): `scheme: {}` makes XcodeGen generate a shared `BodiceBlock` scheme. `CODE_SIGNING_ALLOWED=NO` with `archive` creates an unsigned `.xcarchive`. The IPA is `Payload/BodiceBlock.app`, zipped with `-y`, which keeps symlinks.
- OPEN (verification gap): Linux has no Swift/Xcode. The first real compile and `swift test` happen on the macOS runner. `DEVELOPER_DIR` assumes `Xcode_26.6.app` is on the `macos-26` image.
