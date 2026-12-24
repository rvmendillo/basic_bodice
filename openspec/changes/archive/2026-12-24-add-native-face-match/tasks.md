# Tasks

## 1. FaceKit (Swift port, goldens)

- [x] 1.1 `ios/BodiceKit/Package.swift`: add the `FaceKit` library and `FaceKitTests` targets (Foundation only)
- [x] 1.2 Port `js/avatar.js`: `readChunks`, `parseAvatar`, `parseParts`, `measuresWith`, `solveWeights`, `morph`, `normals`, `renderPositions`, `placePart`. Port `js/look.js`: `cleanLook`, presets, hairstyles
- [x] 1.3 Port `js/facefit.js`: regions, `similarity`, `solve`, `headPose`, `fitFace`, colour sampling, hair features and pick, `exactFace` with the harmonic field, pack and unpack, `faceChecks`
- [x] 1.4 Port `js/facetex.js`: `delaunay`, `faceTriangles`, `triMask`, `feather`, `colourMatch`, `grey`, `ssim`, `resampleGrey`, `bake`
- [x] 1.5 Add `HeadRender`, a CPU render of the head front on (three.js camera, lights, diffuse PBR, ACES), and the pixel-likeness check built on it
- [x] 1.6 Add `scripts/ios-face-golden.mjs` (synthetic avatar faces and pixels) → `ios/BodiceKit/Tests/FaceKitTests/Golden/`, then the `FaceKitTests` that compare them; `swift test` passes on Linux and in CI

## 2. MediaPipe and assets

- [x] 2.1 Add `ios/scripts/mediapipe.sh`: the 0.10.35 tarballs, checked by SHA-256, into `ios/Vendor/` (git-ignored)
- [x] 2.2 Update `ios/project.yml`: link the xcframeworks statically, force-load the graph library for each SDK, add `-lc++` and the system frameworks; bundle the two `.task` models and `assets/` (avatar, parts, hair, textures, landmark map)
- [x] 2.3 Add `FaceDetector`: the Face Landmarker (image mode, two faces, matrices, CPU) and the hair segmenter (category mask), off the main thread

## 3. The app

- [x] 3.1 `Profile.look` (optional) and the look in `DraftModel`; the body shaped to the measurements
- [x] 3.2 The 3D tab: RealityKit person (head and shoulders), Front, Side, Back and Face, drag and pinch, in portrait and landscape
- [x] 3.3 Customize: body, hairstyle (nine, or none), the colours of skin, hair and eyes with alpha and presets
- [x] 3.4 Match my face, from a photo or the camera: the web's messages, report, numbers, checks and hints; Wear my face; Use this face (off for Poor); Try another photo; the photo let go on close
- [x] 3.5 `FaceStore`: AES-GCM under a key derived through the Secure Enclave, excluded from backups; Delete face
- [x] 3.6 Join Steps and Pattern in a Draft tab, then Measure, Draft, 3D, Export, Notes; update the screenshot UI tests

## 4. CI and tests

- [x] 4.1 Add `scripts/ios-face-web.mjs`: render the web's test face and record its points, matrix and pipeline results; a Linux job in `ios.yml` uploads them
- [x] 4.2 Add the `BodiceBlockTests` target (hosted in the app, simulator): the iOS points against the web's (within 1% of the eye distance on average), the pipeline on the web's points equal to the web's, 1:1 on the iPhone's points (Good, worst under 0.1 mm, five checks ✓, SSIM ≥ 60%), and the face store sealed with Delete
- [x] 4.3 Add UI screenshots of the 3D tab and of Match my face (the rendered test face) in portrait and landscape
- [x] 4.4 `ios.yml`: MediaPipe fetched, goldens checked, the artifact downloaded, the path triggers extended; CI green

## 5. Docs and release

- [x] 5.1 Update the user guide (the native 3D and Match my face), CHANGELOG (Native 1.3.0), decisions, and the third-party notices (MediaPipe)
- [x] 5.2 Native 1.3.0 (build 4) in `ios/project.yml`; story 9.7 done; `openspec validate --all --strict`
- [x] 5.3 `npm run check` at 100% (web unchanged, new scripts linted); deploy check: the live web version unchanged (native-only release)

## Workflow follow-up

- Archive with `openspec-archive-change add-native-face-match` once native 1.3.0 is green in CI.
