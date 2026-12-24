---
title: '1:1 face match in the native app'
type: feature
ticket: '9-7-native-face-match'
created: '2026-12-23'
status: done
baseline_revision: '1c4067d8c3ddd5b670c3590d217fc34c15b35b89'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [inline-adversarial, inline-edge-case]
review_loop_iteration: 0
context: ['docs/stories/9-7-native-face-match.md', 'openspec/changes/add-native-face-match/design.md', 'js/facematch.js', 'tests/facefit.test.mjs']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.7 AC1–AC9; OpenSpec add-native-face-match (native-ios: Native face match equal to the web; The 3D person in the native app; A native face photo stays on the iPhone).

**Problem:** The native app has no 3D person and no face match. The user said "focus on 1:1 face matching", after asking for the web's features in native screens.

**Approach:**
- Port the web's face pipeline line for line to Swift (`FaceKit`, held to web goldens).
- Find the face points with MediaPipe for iOS and the web's own models.
- Show the result on a RealityKit person.
- Prove parity in CI on the web's own rendered test face.

Success signal: CI shows the iOS points within 1% of the eye distance of the web's, the same answers on the same points, and 1:1 with all checks ✓ in the simulator.

## Boundaries & Constraints

**Always:**
- Constitution VI: the photo is read on the iPhone only and let go; the face texture and offsets are kept only encrypted, never in backups; tests use faces rendered from the avatar; no face image is committed.
- The JS operation order, V8's `Math.hypot` and `Math.round`, `Uint8ClampedArray` stores, and `Float32Array` stores as `Float`.
- Goldens are made by the web engine and never edited by hand.
- MediaPipe is pinned by version and SHA-256, and never committed.
- Portrait and landscape.

**Never:**
- Changing `js/` to suit the port.
- A web view or JavaScriptCore for the face.
- The garment drape or the free-server profile (later stories).
- The restyle to the web's branding (after this story).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC3 | The web's points | Test face points from MediaPipe WASM | Weights to 1e-9; offsets to 1e-6 m; the same check results | No error expected |
| AC1 | Same photo | The web's rendered test face | iOS points within 1% of the eye distance, on average | No error expected |
| AC4 | 1:1 in the simulator | The test face, iOS points | Good; worst under 0.1 mm; 5 checks ✓; SSIM ≥ 0.6 | No error expected |
| AC6 | No face | A blank image | "No face found: use a clear, front-facing photo of one face." | Nothing matched |
| AC6 | Two faces | Two faces found | "More than one face: use a photo of one face." | Nothing matched |
| AC6 | Turned | Pose > 20° | "The face is turned or tilted (N°): face the camera, head level, and try again." | Nothing matched |
| AC6 | Poor | after ≥ 0.07 | Verdict Poor; Use this face is off | No error expected |
| AC7 | Kept | Use, with Wear on | Sealed files; no PNG readable | A failed save keeps the model face, with a message |
| AC7 | Delete | Delete face | Files gone; the model face back | No error expected |
| AC2 | Old profile | A profile saved by 1.2.0 (no look) | The default look | No error expected |

</frozen-after-approval>

## Code Map

- `js/avatar.js`, `js/look.js`, `js/facefit.js`, `js/facetex.js` -- the sources to port, line for line (do not change them).
- `js/facematch.js` -- the pipeline order to mirror in the app: `matchFaceNow`, `faceLayer`, `pixelCheck`; the message texts and the 7 rows.
- `js/view3d.js` -- the camera (fov 30°, the face view at the head +0.75 m, up +Z), the lights (hemisphere 1.5, key 2.1 at (−1.5, −2.5, 2.5), rim 0.8 at (2, 2, 1.5)), the materials, the skin compositing (tint multiply, then the face layer over it).
- `tests/facefit.test.mjs`, `tests/facetex.test.mjs` -- the synthetic faces (`photoOf`, `fitted`) that the golden script reuses.
- `tests/e2e/run.mjs:314-325` -- the test-face render (face weights k%4: 0.8 / −0.6 / 0, skin `#c68e68ff`, no hair, 480×600) for `scripts/ios-face-web.mjs`; `tests/e2e/server.mjs` `serve`.
- `scripts/ios-golden.mjs` -- the golden script's style (it writes into the Kit's tests); CI diffs its output.
- `ios/BodiceKit/Package.swift` -- add `FaceKit` and `FaceKitTests`.
- `ios/BodiceKit/Sources/BodiceKit/Fractions.swift` -- `jsRound` exists there; FaceKit keeps its own small helpers, so it has no dependency on BodiceKit.
- `ios/BodiceBlock/DeviceKey.swift` -- the Keychain helpers and the simulator fallback pattern to reuse for `FaceStore`.
- `ios/BodiceBlock/ProfileStore.swift`, `DraftModel.swift` -- `Profile.look` (optional) and the measurements for `solveWeights`.
- `ios/BodiceBlock/BodiceBlockApp.swift` -- the tabs: Measure, Draft, 3D, Export, Notes.
- `ios/project.yml`, `.github/workflows/ios.yml` -- MediaPipe, resources, the hosted test target, the web-face job.
- `ios/BodiceBlockUITests/ScreenshotTests.swift` -- the Draft tab; 3D and face shots.
- MediaPipe iOS API, from the 0.10.35 headers:
  - `FaceLandmarker(options:)` with `FaceLandmarkerOptions` (`baseOptions.modelAssetPath`, `.delegate = .CPU`, `runningMode = .image`, `numFaces`, `outputFacialTransformationMatrixes`);
  - `detect(image: MPImage)` returns `faceLandmarks: [[NormalizedLandmark]]` and `facialTransformationMatrixes: [TransformMatrix]` (`data: UnsafeMutablePointer<Float>`, rows, columns);
  - `ImageSegmenter` with `shouldOutputCategoryMask` returns `categoryMask: Mask` (`uint8Data`, width, height);
  - `MPImage(uiImage:)`.

## Tasks & Acceptance

**Execution:**
- [ ] `ios/BodiceKit/Package.swift`, `Sources/FaceKit/{JS,Avatar,Look,FaceFit,FaceTex,HeadRender}.swift` -- the port and the CPU head render -- AC2, AC4.
- [ ] `scripts/ios-face-golden.mjs`, `Tests/FaceKitTests/*` -- goldens and tests (Linux `swift test`, then CI) -- AC2.
- [ ] `ios/scripts/mediapipe.sh`, `ios/project.yml`, `.gitignore` -- the pinned, checksummed fetch, static link and resources -- AC1.
- [ ] `ios/BodiceBlock/{FaceDetector,Person,PersonView,LookView,FaceMatchView,FaceStore,DraftTab}.swift` and changes to `ProfileStore`, `DraftModel`, `BodiceBlockApp` -- the app -- AC5–AC7.
- [ ] `scripts/ios-face-web.mjs`, `ios/BodiceBlockTests/FaceMatchTests.swift`, UI shots, `ios.yml` -- parity, 1:1 and screenshots -- AC1, AC3, AC4, AC9.
- [ ] Docs: user guide, CHANGELOG, decisions, notices; 1.3.0 (4) -- AC9.

**Acceptance Criteria:**
- AC5: WHEN the 3D tab opens, the app shall show the person shaped to the measurements, with Front, Side, Back and Face, in portrait and landscape.
- AC7: WHILE Match my face is open, the app shall hold the photo in memory only, and shall release it when the sheet closes.

## Implementation Notes
- **Linux Swift 6.2:** FaceKit is built and tested with the Linux toolchain (`/opt/swift`) in a scratch package that links the sources (NotesKit needs CryptoKit). Release and debug: 15 tests green. On macOS CI the golden diff and `swift test` passed too (run 51332984367).
- **Linux-only surprises:** JSONSerialization returns NSDecimalNumber for long decimals, and its `doubleValue` is not the nearest double, so it is read from its digits. One BodiceKit expression (`Skirts2.swift`) needed `Array(...)` for the Linux type checker; the meaning is unchanged.
- **Name clash:** BodiceKit has a `Pt` type, so FaceKit's point is `P2`.
- **Web parity data:** `scripts/ios-face-web.mjs` reproduces the e2e's test face. The app's CSP refuses fetching data: URLs, so the PNG comes from `canvas.toBlob`. The web gives Good with 4473 vertices moved, checks ✓✓✓✓✓, and hair short03.
- **Files:**
  - FaceKit: `JS`, `Avatar`, `Look`, `FaceFit`, `FaceTex`, `HeadRender`.
  - App: `Images`, `FaceDetector`, `FaceMatching`, `FaceMatchView`, `FaceStore`, `PersonModel`, `PersonStage`, `PersonView`, `LookView`, `DraftView`.
  - `ios/scripts/mediapipe.sh`, `project.yml`, `BodiceBlockTests`, UI tests, `ios.yml`.

## Plan Change Log

## Review Triage Log
Pass 1, inline (adversarial and edge-case lenses; subagents unavailable until 25 Dec). Verdicts: high 0, medium 1, low 2, false 2, maybe-false 1.

| # | Finding | Verdict | Route | Evidence / action |
|---|---|---|---|---|
| 1 | Closing Match my face while a match runs: the task finishes later and stores the outcome (the photo's pixels in `overlay`) after the sheet closed. | medium | patch | It broke "let go when the sheet closes" (AC7). Fixed: `FaceSession` counts closings and drops a late result. |
| 2 | The head-and-shoulders cut (nape − 0.10 m) can show the top of the chest when zoomed out. | low | patch | The female nape is at 0.479 and the bust at 0.331, so the cut at 0.379 leaves the upper chest. Raised to nape − 0.07 m. |
| 3 | Constitution VI describes the face store as the web's IndexedDB only. | low | patch | The native store is new behaviour the binding spec did not cover. Amended VI (1.3.1) to name the native store. |
| 4 | `faceChecks` reads `f1[263]`: it crashes with fewer than 264 face points. | false | reject | Every caller passes the 468 face points (FaceMatching, tests). The JS would compute NaN, but the path cannot be reached. |
| 5 | `FaceStore.load()` at launch could make a Secure Enclave key with no face kept. | false | reject | `open()` (which calls `key()`) runs only after both files are read; with none kept it returns first. |
| 6 | MediaPipe's iOS transform matrix may be transposed against the web's packed data, so the pose would differ. | maybe-false | defer → CI | The parity test prints both and compares poses within 3°. The pose check uses the matrix only for the turn limit. Settled by CI. |
| CI run 3 | Every MediaPipe call stopped the app | Patched: `-ObjC` link flag (its ObjC categories) | 7e7a440 |
| CI run 4 | Unsigned simulator: Secure Enclave reported, no Keychain, `notMade` | Patched: simulator-only per-run key on any key failure | b4dbe07 |
| CI run 4 | 3D tab stopped the app on the Intel-Mac simulator | Patched: CPU render where there is no Apple GPU (simulator only) | b4dbe07 |

## Design Notes
- **Coordinates:** a point (x, y, z) becomes (x, z, −y) for RealityKit (a proper rotation; the winding is kept).
- **Store layout:** `Application Support/face/me.bin` and `me-shape.bin`, each `AES.GCM.SealedBox.combined`, with AAD "me" and "me:shape" (the web's keys); the folder is excluded from backups.
- **The pixel check** follows the web order:
  1. morph;
  2. render front on (CPU, the web's camera and lights);
  3. find the points (MediaPipe);
  4. a similarity over the face triangles' points;
  5. `resampleGrey`;
  6. `ssim` within the triangle mask.
- **Parity data** (`web-face.json`): `{ w, h, points [478][3], matrix [16], weights [30], before, after, regions, verdict, pose, look, hair, exact { ids, dx, dz }, checks [{ id, ok, detail }] }`, with the web's measurements (size 8) and `DEFAULT_LOOK`.

## Verification

**Commands:**
- `cd ios/BodiceKit && /opt/swift/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swift test --filter FaceKitTests` -- expected: all FaceKit goldens pass (Linux).
- `node scripts/ios-face-golden.mjs /tmp/g && diff -r /tmp/g ios/BodiceKit/Tests/FaceKitTests/Golden` -- expected: no difference.
- `npm run check` -- expected: lint clean, 100% lines and functions of `js/`.
- CI `ios` -- expected: green; the parity numbers printed; the 3D and face screenshots look right.
- `npx -y @fission-ai/openspec@2.4.1 validate --all --strict` -- expected: valid.
