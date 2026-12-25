---
title: 'A hyperreal face in the native app (TrueDepth scan, sharper texture, face sliders)'
type: feature
ticket: '9-8-native-hyperreal-face'
created: '2026-12-23'
status: in-progress
baseline_revision: '7e7a440e73387e0fc409c8ba4f51a5793f57879a'
route: full
route_source: auto
risk: high
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['docs/stories/9-8-native-hyperreal-face.md', 'openspec/changes/add-native-face-scan/design.md', 'js/facecloud.js', 'ios/BodiceBlock/FaceMatching.swift']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.8 AC1–AC7; OpenSpec add-native-face-scan (native-ios: A sharper face from a photo; Face sliders; A TrueDepth face scan).

**Problem:** The user asked: "is there a better native script that can do hyperrealistic face like exact match pixel by pixel like the sims 4?" Native 1.3.0 guesses depth from one photo and bakes from a 720-px copy.

**Approach:**
- Measure the face with ARKit (Face ID camera), through the web's own depth code (`headDepth`/`profileTargets`, ported with goldens), for the 1:1 profile.
- Bake the texture from three views lined up in 3D, with the light evened out.
- Bake photos at up to 2048 px.
- Add the 30 face changes as sliders.

Success signal: the goldens and the synthetic-view tests pass in CI; on the user's iPhone the scan gives Good with every check ✓, including the profile.

## Boundaries & Constraints

**Always:**
- Constitution VI: frames in memory only, dropped after matching, nothing uploaded.
- The photo path's parity with the web is kept: the 720-px fit and 1:1 warp are unchanged.
- The scan falls back to the front view's bake when the 3D line-up is more than 6 mm off.

**Never:**
- ARKit's own 1220-vertex topology mapped to the avatar.
- A neural renderer.
- Changes to `js/`.
- The web app (unchanged).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC4 | Depth on the made-up head | The e2e's FLAME-sized head, the grid of points | The web's depths, coverage and noseOff to 1e-9 | Eyeballs only: no depth |
| AC5 | One front view | The tex golden's photo and points | `bakeViews` equals `bake`, texel for texel | No error expected |
| AC5 | Side views | Renders at yaw ±0.6 | More texels covered; the pattern kept (SSIM > 0.5) | No error expected |
| AC5 | Light | A shading of 1.25 / 0.8 / 5 / 0.01 | Darker / lighter / clamped at 1.6 and 0.6 | Without an estimate: no change |
| AC1 | Sharper bake | A fine checker at full and half size | The full size keeps more detail | No error expected |
| AC3 | Scan finds no face | No upright face in the front frame | "No face found: look straight at the camera, in even light, and scan again." | Nothing matched |
| AC2 | Slider | Moved and let go | The look is saved; the person rebuilds | No error expected |

</frozen-after-approval>

## Code Map

- `js/facecloud.js` `twoPoint`, `headDepth`, `profileTargets` → `FaceKit/FaceDepth.swift` (line for line; `depthAtPoints` is headDepth after its line-up).
- `FaceKit/FaceViews.swift`: `similarity3` (Horn), `largestEigenvector` (Jacobi), `BakeView`/`bakeViews` (the `bake` raster for any camera), `shIrradiance` (bands 0–1, ARKit's planar layout: 9 R, 9 G, 9 B), `RGBAImage.scaled`/`turned`, `turnedPoint`.
- `FaceKit/FaceTex.swift`: `faceLayer`/`skinComposite` for a layer larger than the skin.
- `ios/BodiceBlock/FaceMatching.swift`: `run`/`fitAndWarp` take `depthPx` (→ `profileTargets` → `exactFace(depth:)` and the profile check) and `bakeOverride`; photos bake from up to 2048 px into 2048.
- `ios/BodiceBlock/FaceScan.swift`: `ScanFrame` (projection with ARKit's intrinsics; camera space x right, y up, z back), `UprightView` (the turn that makes MediaPipe find one upright face), `measuredDepth`, `runScan`, `FaceScanner` (polls `session.currentFrame`; front |yaw| < 6°, sides 18–40°).
- `ios/BodiceBlock/FaceScanView.swift`, `LookView.swift` (scan button, `FaceSliders`), `PersonView.swift` (`startScan`, latest-scene guard), `FaceMatchView.swift` (`matchScan`).
- `scripts/ios-face-golden.mjs` `depth.json` (the made-up head from `tests/helpers/glb.mjs`).

## Tasks & Acceptance

**Execution:**
- [x] FaceKit ports and new maths, with goldens and synthetic tests (Linux `swift test`: 23 tests green).
- [x] App: sharper bake, sliders, scan capture and pipeline; UI test step for a slider.
- [ ] CI green; screenshots checked; docs; native 1.4.0 (5).
- [ ] The user's on-device scan check (story checklist).

**Acceptance Criteria:**
- AC3: WHEN the scan has its three views, the app shall match them and show the report with "Scanned on this iPhone. Nothing was uploaded."
- AC6: WHEN the scan ends, the app shall hold no frame.

## Implementation Notes
- **ARKit's SH layout** is planar (Apple: separate red, green and blue planes). The order inside each set is not documented, so only bands 0–1 are used, and the shading factor is clamped to 0.6–1.6.
- **The front frame's turn** is not assumed. It is found by trying the four quarter turns until MediaPipe finds one face with roll under 35°, so the camera's sensor orientation and mirroring need no guess.

## Plan Change Log

## Review Triage Log

| Lens | Finding | Decision |
|------|---------|----------|
| edge | `measuredDepth`: an empty ARKit mesh crashes on `Z.sorted()[Z.count / 2]` | Patched: no mesh, no depth |
| adversarial | A scan also made a 2048 copy of the front view it never used | Patched: no copy when the scan bakes |
| adversarial | Face sliders: VoiceOver's adjust has no drag, so the value never reached the person | Patched: committed at once when not dragging |
| edge | Reset the face left a dragged value showing | Patched: cleared |
| adversarial | UI test 420 s limit: the 2048 bake is slow on the Intel simulator (unit match 239 s, was 88 s) | Patched test limit to 900 s; bake speed goes to the performance pass (#43) |
| edge | A side view MediaPipe cannot read upright is left out | Kept: the report says how many views were used |
| adversarial | The 3D line-up may be off (ARKit and avatar points disagree) | Kept: more than 6 mm off falls back to the front view's bake |
| adversarial | ARKit's SH order within each colour is undocumented | Kept: bands 0–1 only, shading clamped 0.6–1.6 |
| edge | Turning fast past 40° between polls skips a side | Kept: the guide keeps asking until both sides are kept |
| adversarial | Frames (about 11 MB each) are held while matching | Kept: three frames, let go after the match (Constitution VI) |
| edge | A photo stored before 1.4.0 has a 1024 layer | Kept: `faceLayer`/`skinComposite` take either size |

## Verification

**Commands:**
- `swift test -c release` (scratch package, Linux) -- expected: FaceKit's 23 tests green, including DepthTests, ViewsTests and TurnTests.
- `node scripts/ios-face-golden.mjs /tmp/g && diff -r /tmp/g ios/BodiceKit/Tests/FaceKitTests/Golden` -- expected: no difference.
- CI `ios` -- expected: green; the slider screenshot shows the change.
- On device -- expected: the story's checklist.
