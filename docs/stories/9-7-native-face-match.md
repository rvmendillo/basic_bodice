# Story 9.7: 1:1 face match in the native app

Status: in-progress

## Story
As someone using the native app, I want to match my face from a photo exactly as the web app does, so the native app's person looks like me while the photo stays on my iPhone. That means:
- the same face points;
- the same fit;
- the head warped 1:1 onto the photo's points;
- the face from the photo worn by the 3D person;
- the same face geometry check.

Decisions:
- "i want same branding and appearance and features whole app": the user chose "Native screens, restyled".
- Then "focus on 1:1 face matching": this story comes before the restyle.

## Acceptance Criteria
1. **The same face points.**
   - The photo's 478 face points come from MediaPipe's Face Landmarker for iOS (`MediaPipeTasksVision` 0.10.35: static libraries, CPU delegate). It uses the web's own model file, `vendor/mediapipe/face_landmarker.task`.
   - The hair mask comes from MediaPipe's hair segmenter (`vendor/mediapipe/hair_segmenter.task`).
   - CI checks this on the web's own rendered test face: the iOS points must equal the web's (MediaPipe WASM in Chromium) to within 1% of the eye distance on average.
2. **The same fit and 1:1 shape.** `FaceKit` (Swift) ports `js/avatar.js`, `js/facefit.js`, `js/facetex.js` and `js/look.js`:
   - the body shaped to the measurements;
   - the fit of the 30 face changes and the checker's numbers;
   - the colours and the hairstyle;
   - the exact warp, with pack and unpack;
   - the face geometry checks;
   - the face triangles, feather, colour match, SSIM and the projection bake.

   Golden files from the web engine (`scripts/ios-face-golden.mjs`) must match: doubles to 1e-9, and the stored float32 values to their own precision.
3. **The same answer on the same points.** CI gives the native pipeline the web's points for the test face. It must reach the web's face weights, its 1:1 offsets (to 1e-6 m) and its check results.
4. **1:1 in the simulator,** on the rendered test face, with the iPhone's own points:
   - a Good match;
   - every face point where the photo has it (worst under 0.1 mm);
   - all five face geometry checks ✓;
   - pixel likeness of at least 60% (SSIM of the person wearing the face, rendered front on).
5. **The 3D person,** in a new 3D tab. The 3D view shows a person shaped to the measurements, head and shoulders (the garment drape comes later).
   - **Views:** Front, Side, Back and Face; drag to turn, pinch to zoom.
   - **Customize:** body (female or male), hairstyle (nine, or none), and the colours of skin, hair and eyes, with alpha.
   - **Face:** Match my face from a photo (library or camera), and Delete face.
   - It works in portrait and landscape.
6. **Match my face,** with the web's wording:
   - the status;
   - the photo with the face points found (green) and the matched face (orange);
   - the verdict and the seven rows of numbers;
   - the face geometry check (✓ or ✗, with details);
   - the hints and the honest limits;
   - "Wear my face from the photo";
   - "Use this face, hairstyle and colours", turned off for a Poor match;
   - "Try another photo".

   The messages for no face, more than one face, and a turned head are the web's.
7. **Privacy (constitution VI).**
   - The photo is read on the iPhone only. It is never uploaded, stored, cached or logged, and it is let go when the sheet closes.
   - The profile keeps the look: face weights, colours and hairstyle.
   - If the user chooses, the face texture and the 1:1 offsets are kept too. They are AES-GCM encrypted under a key that only this iPhone's Secure Enclave can derive, in the app's own storage. They are excluded from backups and never synced or exported.
   - Delete face removes both.
   - Tests use faces rendered from the avatar only.
8. **Not in this story:**
   - the higher-quality profile from the free server (web 1.38.0);
   - the garment drape.
9. **Done when CI `ios` is green:**
   - goldens current;
   - `swift test` (FaceKit);
   - the web test face and its points made by the web code (a Linux job);
   - the parity and 1:1 tests in the simulator;
   - screenshots of the 3D tab and of Match my face in both orientations;
   - an unsigned IPA.

   Version: native 1.3.0 (build 4).

## Tasks (slices)
- [x] 9.7a: `FaceKit` with goldens (avatar, look, face fit, face texture) and a CPU head render for the pixel check; `swift test`.
- [ ] 9.7b: the app side.
  - MediaPipe for iOS: a pinned download, checked by SHA-256, linked statically. The avatar files and the two models go in the app bundle.
  - The 3D tab (RealityKit), Customize, Match my face, and the encrypted face store.
  - A Draft tab (Steps | Pattern, as on the web) so that five tabs still fit.
- [ ] 9.7c: in CI, the web test face and its points (Playwright, Linux job), the parity and 1:1 tests in the simulator, and the screenshots. Then docs, and native 1.3.0.

## Dev notes
- **Coordinates:** the avatar is Z up, front −Y, in metres. RealityKit is Y up, front +Z, so a point (x, y, z) becomes (x, z, −y).
- **JavaScript numbers,** kept:
  - `Math.hypot` as V8 does it (scaled, with Kahan summation);
  - `Math.round` (ties towards +∞);
  - `Uint8ClampedArray` stores (ties to even);
  - `Float32Array` stores;
  - the operation order.
- **The pixel check** renders the head on the CPU (FaceKit). The web renders it with three.js, so the native SSIM is the native render's own.
- **No images are committed:** the test face is rendered in CI by the web code (constitution VI; `tests/vault.test.mjs` refuses images outside `icons/`, `store/` and the 3D textures).
