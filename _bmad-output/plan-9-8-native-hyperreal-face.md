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

| Source | Finding | Outcome |
|---|---|---|
| CI run 1 | A test expression the macOS compiler could not type-check in time | Patched: split (06dc0c3) |
| CI run 2 | FaceScan used `ARView` without importing RealityKit | Patched (0e648c1) |
| CI run 3 | testPersonAndFaceMatch ran out of its 7 minutes, three times; every other test passed. The app was compiled without optimisation for the tests, and the 2048-pixel bake about doubled the match there (parity test 124 s in 1.3.0, 213 s here) | Patched: the simulator tests compile with the released app's optimisation; the app's code is unchanged |

## Verification

**Commands:**
- `swift test -c release` (scratch package, Linux) -- expected: FaceKit's 23 tests green, including DepthTests, ViewsTests and TurnTests.
- `node scripts/ios-face-golden.mjs /tmp/g && diff -r /tmp/g ios/BodiceKit/Tests/FaceKitTests/Golden` -- expected: no difference.
- CI `ios` -- expected: green; the slider screenshot shows the change.
- On device -- expected: the story's checklist.

## Code Review

### 2026-12-24
Two passes, both inline and in turn (no subagents): `bmad-review` (adversarial, edge cases, verification gaps), then `bmad-code-review` (its lenses, and the intent: story 9.8, the OpenSpec change, the constitution). Read by inspection of `279ff18..0e648c1`; the fixes are checked by CI, and the scan still needs the story's device checklist.

**Code review complete.** 1 `decision-needed`, 7 `patch`, 3 `defer`, 4 rejected.

- [x] [Review][Decision] Reset the face, with a matched face worn, leaves neither your face nor the model's. The matched slider values go to zero, but the 1:1 offsets were measured on top of them and stay. The user guide says the sliders go "back to zero". Options: keep it as documented; go back to the matched values (they would be kept, encrypted, with the face). Recommended: the matched values, because Reset then gives back the face that was matched. Done as recommended in story 9.9 (native 1.4.1), with the three deferred findings below.
- [x] [Review][Patch] high: the scan could not finish with the phone upright. The guide read the head's turn along ARKit's camera x, which runs along the phone's long side, so a turn to the side counted as a nod and neither side view was kept. It now reads the camera's axis in the face's space (`headTurn`), the same however the phone is held [ios/BodiceBlock/FaceScan.swift]
- [x] [Review][Patch] medium: nothing tested the scan from its frames to its face. A simulated scan of the avatar now does, with the sensor's sideways image and ARKit's axes [ios/BodiceBlockTests/FaceMatchTests.swift]
- [x] [Review][Patch] medium: the slider UI test looked for a button named "Face", also a part of the turn-to control; it moved the nose while the person showed the back, and checked nothing after. It now finds the group, looks from the side and checks that the person changed [ios/BodiceBlockUITests/ScreenshotTests.swift]
- [x] [Review][Patch] medium: when the side views did not line up, the report still said the texture came from all the views [ios/BodiceBlock/FaceScan.swift]
- [x] [Review][Patch] medium: with the camera refused, the scan said "Look at the camera" for ever; it now says where to allow it [ios/BodiceBlock/FaceScan.swift]
- [x] [Review][Patch] medium: photos were cut to 1920 pixels before the 2048-pixel bake (AC1 says up to 2048) [ios/BodiceBlock/FaceMatchView.swift]
- [x] [Review][Patch] low: a message over the person ("still loading: try again") never went away, now also after a scan [ios/BodiceBlock/PersonView.swift]
- [x] [Review][Defer] Side views have no test for what hides what: the nose could leave its colour on the far cheek [ios/BodiceKit/Sources/FaceKit/FaceViews.swift] — deferred: maybe-false (medium if true); a look at the scanned face from the side on a device settles it
- [x] [Review][Defer] The 6 mm line-up limit has little room: perspective alone gives about 3 to 5 mm at 25 to 40 cm (worked out on the avatar's face points) [ios/BodiceBlock/FaceScan.swift] — deferred: maybe-false (medium if true); the report now says when the side views were not used
- [x] [Review][Defer] Each change of the look scales and lays the 2048-pixel face again, and keeping a face compresses 16 MB on the main thread [ios/BodiceKit/Sources/FaceKit/FaceTex.swift, ios/BodiceBlock/FaceStore.swift] — deferred: maybe-false (medium if true); times on a device settle it

Rejected:
- false: a point with no measured depth is pinned to the wrong depth. The design keeps the estimated depth there, as the web does.
- false: the side views use the wrong space, since the line-up is made on the front view. The face's own space is the same in every frame, and each view projects through its own anchor.
- false: an older person can replace a newer one while sliders move. `rebuild` drops every scene but the last asked for.
- low: the depth filter for the inside of the head does nothing in metres. The measured face has no inside, so nothing is there to drop.
