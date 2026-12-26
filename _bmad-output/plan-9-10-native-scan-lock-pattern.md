---
title: 'Native 1.5.1: working face scan, app lock first, web-style pattern screen'
type: bugfix
ticket: '9-10-native-scan-lock-pattern'
created: '2026-12-25'
status: in-review
baseline_revision: '42c9a08af49ca0d4967564000ca0b435dc644dea'
route: full
route_source: auto
risk: high
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['.specify/memory/constitution.md', 'docs/process.md', 'js/draw.js', 'index.html']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** On native 1.5.0, testing on the device found four problems:
- The Face ID scan screen is black or stuck, and its ticks never turn green.
- A photo match gives a face shape that is not the user's.
- The app never locks when it goes to the Home Screen.
- On launch, the app's screens show for a moment before any lock.
- The Pattern screen looks worse than the web's.

**Approach:**
- Make the scan robust: ask for camera permission first, add a session delegate with messages, convert the frames with vImage, loosen the gates, start the session once the view is in a window, and let a scan reshape the face more strongly.
- Add an app lock: Face ID or the passcode, shown as the first view, locking again when the app leaves the foreground.
- Rebuild the Pattern screen to the web's layout.

Success signal, on the device:
- the scan reaches Good;
- the app opens on the lock screen;
- the app is locked again after the Home Screen;
- the Pattern screen matches the web's layout.

## Boundaries & Constraints

**Always:**
- Constitution VI: the face stays on the phone, encrypted. No frame is stored.
- The lock uses `LAContext` `.deviceOwnerAuthentication`: Face ID, with the device passcode as the fallback.
- Nothing from the app's screens is drawn before unlock. While the app is inactive, a cover hides the screens (app switcher).
- Portrait and landscape both work.
- Made-up data only in tests.

**Never:**
- Port the web's step-by-step `buildOps` stepper (the 3D draft steps). That is a later story; the Steps tab already exists.
- Add a passphrase or PIN store of our own.
- Change the notes' own Face ID key flow.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| L1 | Launch | Cold start | The lock view is the first frame; Unlock asks Face ID at once | Fails or cancelled: stays locked, with an Unlock button |
| L2 | Background | Active → background, then back | Locked again (default "Immediately"; setting Immediately / 1 min / 5 min) | — |
| L3 | No passcode set | `canEvaluatePolicy` false | Opens unlocked, with a footnote that a passcode is needed for the lock | — |
| S1 | Camera not asked yet | `.notDetermined` | `requestAccess` is called, then the session runs | Denied: the Settings message |
| S2 | Session error or interruption | ARKit error | A plain message; Retry restarts the session | — |
| S3 | Frame conversion fails | Bad pixel buffer | The message "Could not read the camera image" | No silent stall |
| S4 | Front gate | |yaw| < 10°, |pitch| < 20°, 3 frames in a row | Front is kept | — |
| S5 | Side gates | 15° ≤ |yaw| ≤ 45° | Left or right is kept | — |
| F1 | Scan shape | Scan surface up to 12 mm from the warped head | The head is moved onto the scan, with the fade ring | Points beyond 12 mm are left alone |

</frozen-after-approval>

## Code Map

- `ios/BodiceBlock/BodiceBlockApp.swift` -- root: wrap `ContentView` in a new `LockGate` that has `scenePhase` handling.
- `ios/BodiceBlock/AppLock.swift` (new) -- `@Observable AppLock` (`locked`, `unlock()` via `LAContext`, `lockAfter` in `UserDefaults`), plus `LockView` (the logo, the "Basic Bodice Block" title, the Unlock button). Reuse `Image("Logo")` from `MeasureView`'s brand card.
- `ios/BodiceBlock/MeasureView.swift` -- a "Lock after" picker in settings.
- `ios/BodiceBlock/FaceScan.swift` -- `FaceScanner`:
  - becomes `NSObject, ARSessionDelegate`, with `didUpdate`, `didFailWithError`, `sessionWasInterrupted` and `cameraDidChangeTrackingState`;
  - uses a vImage YUV → RGBA conversion (`yuvToRGBA`);
  - `scanStep` moves into FaceKit.
- `ios/BodiceBlock/FaceScanView.swift` -- `ScanARView: ARView` starts in `didMoveToWindow`; a permission `.task`; a Retry button; a yaw guide arrow.
- `ios/BodiceKit/Sources/FaceKit/FaceDetail.swift` -- `displaceToScan` limit 4 mm → 12 mm; add a pure `scanStep(yaw:pitch:held:have:)`.
- `ios/BodiceBlock/FaceMatchView.swift` -- a "Face shape check" line, and the note that the scan gives the closest shape.
- `ios/BodiceBlock/PatternView.swift`, `BlockDrawing.swift` -- the web layout:
  - a white sheet with a 1" grid in `#e5e5ea`;
  - colours: back `#0a84ff`, front `#ff375f`, darts and guides `#8e8e93`, ink `#3a3a3c` (`js/draw.js` COLORS);
  - a legend row (Back, Front, Guide);
  - a zoom bar (− / % / + / Fit / Full screen);
  - Labels and Grid toggles saved with `@AppStorage`;
  - a "View in 3D" cell.
  - The PDF/PNG `draw(in:)` gets the same colours and grid. The colours come from which outline is a back piece and which a front piece (`Outline.name`).
- `ios/BodiceBlockTests/` -- tests for `AppLock` and `yuvToRGBA`. `ios/BodiceBlockUITests/ScreenshotTests.swift` -- UI tests launch with `UITEST_NO_LOCK`.
- `ios/project.yml` -- 1.5.1 (7); `NSFaceIDUsageDescription` is already set (check it).

## Tasks & Acceptance

**Execution:**
- [ ] `FaceKit/FaceDetail.swift` + `DetailTests.swift` -- 12 mm limit, `scanStep` and their tests -- Linux test.
- [ ] `FaceScan.swift`, `FaceScanView.swift` -- delegate, vImage, gates, window start, permission, Retry -- S1–S5.
- [ ] `FaceMatchView.swift` -- the shape check line.
- [ ] `AppLock.swift`, `BodiceBlockApp.swift`, `MeasureView.swift` -- the lock gate, the cover, the Lock after setting -- L1–L3.
- [ ] `PatternView.swift`, `BlockDrawing.swift` -- the web-style screen.
- [ ] Tests, UI-test env, `project.yml` 1.5.1 (7), story `docs/stories/9-10-*.md`, OpenSpec `fix-native-scan-lock-pattern`, CHANGELOG, user guide.

**Acceptance Criteria:**
- WHEN the app launches, the system shall show only the lock view until Face ID or the passcode succeeds.
- WHEN the app returns from the Home Screen after the Lock after time, the system shall be locked.
- WHEN the app is in the app switcher, the system shall show the cover, not the screens.
- WHEN the user scans in normal light, turning to each side, the system shall tick all three views and match the scan.
- WHEN the Pattern tab shows, the system shall draw the 1" grid, the back in blue, the front in red, the legend and the zoom bar, as the web does.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- The lock is the root `if lock.locked { LockView } else { ContentView }`, so the locked first frame has no delay. `scenePhase == .background` stamps the time; on `.active`, it locks if the time passed. `.inactive` shows the cover.
- The gate logic is a pure function so it can be tested on Linux.

## Verification

**Commands:**
- `swift test` in the FaceKit scratch package -- expected: all green.
- `npx openspec validate --all --strict` -- expected: valid.
- CI `ios` workflow -- expected: green (unit and UI tests, archive).

**Manual checks (device):**
- Launch shows the lock first.
- After the Home Screen, the app is locked.
- The scan reaches Good.
- The pattern screen looks like the web's.

### Implementation and review pass 1 (26 Dec, inline: adversarial + edge cases, then code review)
- **Patched:** the ARSession delegate is now main-actor isolated with `@preconcurrency`. The `nonisolated` version with `assumeIsolated` would send a non-Sendable `ARFrame` across actors, which is an error under Swift 6.
- **Kept:**
  - The "View in 3D" cell is not on the Pattern screen. Pushing a second `PersonView` would build a second RealityKit stage, and the 3D tab already shows the person.
  - The tracking-limited message can be replaced by the next frame's guide text. This is minor, and the guide text is also correct.
  - The cover shows while any system sheet (Face ID for the notes) makes the scene inactive. This is the intended privacy behaviour.
- **Checked:**
  - The lock never shows on a simulator without a passcode, so the unit tests in the host app run unlocked.
  - The UI tests set `UITEST_NO_LOCK` (DEBUG only).
  - vImage uses full range (bias 0/128) for ARKit's `420f` frames.
