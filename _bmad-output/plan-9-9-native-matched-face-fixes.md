---
title: 'The matched face, finished'
type: feature
ticket: '9-9-native-matched-face-fixes'
created: '2026-12-24'
status: in-review
baseline_revision: 'b1273d5'
route: full
route_source: auto
risk: medium
review: thorough
review_source: auto
lenses_ran: [adversarial, edge-case-hunter, verification-gap, intent]
review_loop_iteration: 0
context: ['docs/stories/9-9-native-matched-face-fixes.md', 'openspec/changes/fix-native-matched-face/proposal.md', 'openspec/changes/fix-native-matched-face/design.md']
---


<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.9 AC1–AC6; OpenSpec fix-native-matched-face.

**Problem:** Reset leaves neither the matched face nor the model's. A scan's side views can colour what they cannot see, and a good scan can miss the line-up limit. Each change lays the whole 2048-pixel face again.

**Approach:** Keep the matched values with the face; test each view for what it sees and move it onto its own face points; keep the worn skin between changes. Success signal: each has a test, and the simulated scan stays within its limits.

## Boundaries & Constraints

**Always:**
- What is kept of a face is encrypted, and Delete face removes all of it.
- Faces kept by 1.4.0 and older open.

**Never:**
- Another scan flow, or more views.
- A face image in the repository.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC1 | Reset, matched face | kept values | the matched values | — |
| AC2 | Older face | zlib, no values file | opens; Reset goes to zero | — |
| AC3 | Hidden from a view | 5 cm behind | nothing taken | — |
| AC4 | No face points seen squarely | none | the view is used unmoved | — |
| AC4 | Over 1 cm off | side views | the front view alone, and the report says so | — |
| AC5 | Face deleted while its skin is made | — | not kept | — |

</frozen-after-approval>

## Code Map

- `FaceKit/FaceViews.swift` -- `BakeView.distance`, `HIDDEN_BEHIND`, the depth cells in `bakeViews`, `PointSnap`
- `BodiceBlock/FaceScan.swift` -- the line-up, its limit, snapping each view
- `BodiceBlock/FaceStore.swift` -- `<id>-weights.bin`, LZ4 with zlib read
- `BodiceBlock/PersonModel.swift` -- `matched`, `WornSkin`; `LookView.swift` -- the button
- `docs/user-guide.md` -- "Face sliders": Reset's wording

## Tasks & Acceptance

**Execution:**
- [x] `FaceStore`, `PersonModel`, `PersonView`, `LookView` -- kept values and Reset
- [x] `FaceViews`, `FaceScan` -- hidden parts, snapping, 1 cm
- [x] `PersonModel` -- the worn skin
- [x] Tests: `ViewsTests`, `FaceMatchTests`
- [x] Docs, CHANGELOG, version 1.4.1 (build 6)

## Implementation Notes

- Approval: the user asked for every feature the native app lacks ("implement everything", "i mean all features unimplemented"), with BMAD. No choice in this plan was left open for them; the story lists what was chosen and why.
- The code was written before the story, while the user was choosing BMAD for the new features; it was then checked against this plan and the spec.
- Not compiled in the container (no Swift there): CI `ios` compiles and tests.

## Plan Change Log

## Review Triage Log

### 2026-12-24
Two passes, both inline and in turn (no subagents): `bmad-review` (adversarial, edge cases, verification gaps), then `bmad-code-review` (its lenses, and the intent: story 9.9, the OpenSpec change, the constitution). Read by inspection; CI compiles and tests it.

**Code review complete.** 0 `decision-needed`, 3 `patch` (and 1 from the user), 1 `defer`, 4 rejected.

- [x] [Review][Patch] medium: a face kept by 1.4.0 is zlib; if LZ4 read it as some other bytes instead of failing, zlib was never tried and the face looked lost. Each way is now tried and checked by its size [ios/BodiceBlock/FaceStore.swift]
- [x] [Review][Patch] low: no test would fail if the kept skin ignored a change of skin colour; one now does [ios/BodiceBlockTests/FaceMatchTests.swift]
- [x] [Review][Patch] low: nothing checked the button on a matched face; the screen test now moves a slider, taps Back to my matched face and looks at the slider [ios/BodiceBlockUITests/ScreenshotTests.swift]
- [x] [User][Patch] high: "upload photo not working". The sheet was asked to open while the photos were still closing, which iOS may drop, and a photo that failed to load was ignored in silence; no test opened the photos. The photo is now chosen on the sheet, each failure is shown, and a UI test chooses two real photos [ios/BodiceBlock/{FaceMatchView,LookView,PersonView}.swift, ios/BodiceBlockUITests/ScreenshotTests.swift]
- [x] [CI][Patch] medium: a slider could keep a value the person did not have, and Back to my matched face left it (runs 51583525785 and 51583517230: 0.183 and 0.147 in place of 0.004). A value left over is now kept once the slider rests, and the button lets go of it [ios/BodiceBlock/LookView.swift]
- [x] [CI][Patch] low: the screen test of the photos tapped the icon of the app's own button, named Photo; and the test of the sliders could scroll past the slider and never come back. Both look for the right place now [ios/BodiceBlockUITests/ScreenshotTests.swift]
- [x] [Review][Defer] The side views with a real camera: the story's device checklist — deferred: needs a Face ID iPhone

Rejected:
- false: a person made while a face is deleted keeps its skin. `WornSkin` keeps only what the face worn now asks for.
- false: the snap could fold the picture. Its moves are at most a few millimetres, weighted over 5% of the face's width, and it fades out.
- low: at the nose's edge the depth cells can miss by one, about half a millimetre on the face.
- low: one more 16 MB image in memory while a face is worn; that is the point of it.

## Verification

**Commands:**
- CI `ios` on the branch -- expected: green
- `npx @fission-ai/openspec@2.4.1 validate --all --strict` -- expected: all pass
- `node --test tests/ios.test.mjs tests/docs.test.mjs` -- expected: all pass
