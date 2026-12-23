# Design

## Context
- The web pipeline (`js/facematch.js`) runs these steps:
  1. MediaPipe Face Landmarker (WASM, CPU) finds 478 points and the face matrix; the hair segmenter finds the hair mask.
  2. `facefit.fitFace` fits 30 face changes, with a ridge least-squares fit after a similarity alignment.
  3. `facefit.exactFace` warps the head 1:1: a harmonic field over the mesh, with the face points pinned.
  4. `facetex.bake` lays the photo on the face texture: a projection bake, feathered and colour matched.
  5. Pixel likeness: the textured head is rendered front on with three.js, its points are found again, and SSIM is measured.
- The avatar comes from `assets/avatar.bin` (Anny female and male, 13,718 vertices, 30 face changes), `parts.bin` (eyes, brows, lashes) and `hair-*.bin`, with WebP textures. `assets/face-landmarks.json` maps the 478 points to body vertices.
- The native app (1.2.0) uses SwiftUI with BodiceKit and NotesKit. It has no 3D view. CI runs on `macos-26-intel`. The container has no Xcode, but a Linux Swift 6.2 toolchain can build Foundation-only targets.
- Constitution VI: no face image may be committed. `tests/vault.test.mjs` refuses images outside `icons/`, `store/` and the 3D textures.

## Goals / Non-Goals

**Goals:**
- The same numbers as the web for the same points, and the same points for the same photo, within a tolerance CI measures.
- A native 3D person that wears the matched face, with the web's Customize options.

**Non-Goals:**
- The garment drape (`js/drape*.js`): a later story. Until then the person is shown head and shoulders.
- The free server's profile (`js/facecloud.js`): a later story.
- The restyle to the web's branding: after this story.

## Decisions
1. **The points come from MediaPipe Tasks for iOS 0.10.35, CPU delegate, with the web's model files.** Only the same model gives the same 478-point mesh.
   - Rejected: Apple Vision (76 points on another layout: an approximation, not 1:1).
   - Rejected: a WKWebView running the WASM (not native, which the user chose against).
   - Rejected: TFLite directly (it would re-implement MediaPipe's detector, crop and refinement graph).
2. **MediaPipe is fetched by `ios/scripts/mediapipe.sh`:** pinned URLs on `dl.google.com` (the official CocoaPods sources) and SHA-256 sums, unpacked to `ios/Vendor/` (git-ignored).
   - XcodeGen links the two static xcframeworks, and force-loads the graph library for each SDK, as the pod's `user_target_xcconfig` does. It also links `-lc++` and the pod's system frameworks.
   - Rejected: CocoaPods, which needs a workspace and a Podfile.lock beside XcodeGen, for the same binaries.
3. **`FaceKit`** is a new SwiftPM target, Foundation only, ported line for line:
   - `Float` arrays where the web uses `Float32Array`, and `Double` where it uses numbers;
   - V8's `Math.hypot` (scaled, Kahan) and `Math.round` (ties to +∞);
   - `Uint8ClampedArray` stores (ties to even);
   - the operation order.

   It builds and tests on Linux and macOS (`swift test`). The goldens come from `scripts/ios-face-golden.mjs`: synthetic faces built from the avatar, as in `tests/facefit.test.mjs`, and synthetic pixels.
4. **The pixel check renders on the CPU** (`FaceKit.HeadRender`). It uses three.js's camera, lights, PBR diffuse and ACES tone mapping, so it is deterministic and testable without a GPU.
   - Rejected: RealityKit's `RealityRenderer` (offscreen GPU) — its output cannot be tested in `swift test`, and it is untried here.
   - The native SSIM is therefore of the native render, as the web's is of the three.js render.
5. **The 3D display is RealityKit `ARView` in `.nonAR` mode** (a UIKit view hosted in SwiftUI), with a `PerspectiveCamera`, PBR materials (alpha test for hair, brows and lashes) and a key light.
   - Rejected: SceneKit (soft-deprecated at WWDC25).
   - Rejected: `RealityView` (its iOS camera control does not give Front/Side/Back presets).
   - Points move from Z up to Y up as (x, z, −y), a proper rotation, so the winding is kept.
6. **The face store:** a Secure Enclave P-256 key-agreement key (this device only, no user presence) agrees with its own public key. HKDF-SHA256 turns that into an AES-256-GCM key, with info "Basic Bodice Block face texture v1".
   - The texture (PNG with alpha) and the packed offsets are sealed with the record name as associated data. They are written with complete file protection in `Application Support/face/`, which is excluded from backups.
   - The simulator has no Secure Enclave, so it uses a software key in the Keychain (this device only), as `DeviceKey` does.
7. **The test face is rendered in CI by the web code.** A Linux job uses Playwright with the e2e's own render: the avatar with set face weights, skin `#c68e68ff`, no hair, 480×600.
   - That job also records the web's points, matrix and pipeline results, and uploads them as an artifact. The simulator tests read them (`TEST_RUNNER_WEB_FACE_DIR`).
   - Nothing is committed: the image exists only in CI.
8. **Tabs:** Measure, Draft (Steps | Pattern), 3D, Export, Notes. This is five tabs, so iOS adds no "More" tab; Draft is the web's own name.

## Risks / Trade-offs
- **iOS and WASM points differ a little** (image upload and resizing paths). → A tolerance, with the measured mean and worst errors printed in CI. The pipeline parity test uses the web's own points, so the maths is held to 1e-9.
- **RealityKit UVs, lighting and culling cannot be seen here.** → CI screenshots of the 3D tab in both orientations are checked before the story is closed.
- **The app grows** by MediaPipe (static) and 4.5 MB of models. → No dynamic frameworks to embed; only the two `.task` files are bundled.
- **Intel simulator speed and stuck simulators.** → Each face test gets one image, the test timeouts apply, and the retries are already set.
- **A ported numeric edge case** (a triangle at the flip threshold, ties in Delaunay). → Inputs come from real surfaces, never ties; the goldens cover two bodies and a profile case.

## Migration Plan
- Profiles saved by 1.2.0 have no `look`. They open with the default look (`cleanLook`).
- Nothing else is stored before 1.3.0.
- Rollback: install the 1.2.0 IPA. A stored face then stays sealed and unused.
