# Proposal

## Why
BMAD story 9.7 (`docs/stories/9-7-native-face-match.md`) answers the user's request "focus on 1:1 face matching", which followed "i want same branding and appearance and features whole app" (the user chose "Native screens, restyled").

The native app has no 3D person and no Match my face. The web app (1.25.0, 1:1 since 1.31.0) matches a face from a photo with MediaPipe's face points, a fit of 30 face changes and a 1:1 warp of the head, and checks the result. The native app must give the same result for the same photo.

## What Changes
- **`FaceKit`,** a new Swift library in `ios/BodiceKit`. It ports `js/avatar.js`, `js/look.js`, `js/facefit.js` and `js/facetex.js`:
  - the body shaped to the measurements, and the face changes;
  - the fit and the checker's numbers;
  - colours and hairstyle;
  - the 1:1 warp, with pack and unpack;
  - the face geometry checks;
  - the face triangles, feather, colour match, SSIM and the projection bake.

  It also adds a CPU render of the head, used for the pixel-likeness check. It is checked against golden files that the web engine writes (`scripts/ios-face-golden.mjs`).
- **MediaPipe for iOS** (`MediaPipeTasksVision` / `MediaPipeTasksCommon` 0.10.35, Apache-2.0):
  - a download pinned by version and SHA-256, linked statically;
  - it runs the web's own model files: `face_landmarker.task` and `hair_segmenter.task`, on the CPU.
- **The app:**
  - A 3D tab with the person shaped to the measurements (RealityKit): head and shoulders; Front, Side, Back and Face; drag and pinch.
  - Customize: body, hairstyle, and colours with alpha.
  - Match my face from a photo or the camera, with the web's report and checks; Use this face; Delete face.
  - Steps and Pattern join in one Draft tab (as on the web), so that five tabs fit.
- **The face store:** the face texture and the 1:1 offsets, AES-GCM under a key derived through this iPhone's Secure Enclave, in Application Support, excluded from backups.
- **CI `ios`:**
  - a Linux job renders the web's test face (rendered from the avatar) and its MediaPipe WASM points;
  - the simulator tests check the iOS points against the web's, the same pipeline on the same points, and 1:1 on the iPhone's own points;
  - screenshots of the 3D tab and of Match my face.
- Native 1.3.0 (build 4).

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- `native-ios`: adds the native 1:1 face match: the same points, fit, warp and checks as the web, a 3D person with Customize, and an encrypted face store.

## Impact
- **Code:**
  - `ios/BodiceKit/Package.swift` and `ios/BodiceKit/Sources/FaceKit/*` (new);
  - `ios/BodiceKit/Tests/FaceKitTests/*` (new);
  - `ios/BodiceBlock/*`: a 3D tab, the face sheet, the face store and the Draft tab;
  - `ios/project.yml`: MediaPipe, resources and a unit-test target;
  - `ios/BodiceBlockUITests`;
  - `.github/workflows/ios.yml`;
  - `scripts/ios-face-golden.mjs` and `scripts/ios-face-web.mjs` (new).
- **Dependencies:** Google MediaPipe Tasks for iOS 0.10.35 (Apache-2.0), fetched in CI and never committed. The app grows by the static library and the two model files (about 4.5 MB).
- **Constitution:**
  - VI (face photo stays on the phone): the photo is read on the iPhone only and let go. Only the fitted numbers are kept; the face texture and the offsets are kept encrypted if the user chooses. Tests use rendered avatar faces, made in CI, and no image is committed.
  - IV: portrait and landscape.
  - V: OWASP. The pinned, checksummed download is a supply-chain control; the AES-GCM keys are device-bound.
  - II: `js/` is unchanged (100% coverage stands).
