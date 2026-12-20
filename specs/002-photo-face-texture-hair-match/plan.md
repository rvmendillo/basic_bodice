# Implementation Plan: Photo face texture and hairstyle match

## Technical context
Static ES modules; MediaPipe tasks-vision 1.5.0 (face landmarker, hair segmenter) in a classic worker; three.js.

## Constitution Check (1.2.0)
- I (class notes private): not touched. PASS
- II (100% tests): js/facetex.js, js/facestore.js and the hair functions come with unit tests; the app path with e2e. PASS
- III (class-notes accuracy): drafting unchanged. PASS
- IV (phone, offline, orientations): the hair model (0.8 MB) loads only with Match my face and is in the offline list. PASS
- V (OWASP): the model is vendored and pinned by SHA-256; the face texture is AES-GCM with a non-extractable key. PASS
- VI (face photo stays on the phone, amended 1.2.0): the photo is dropped; the face texture is kept encrypted in this device's IndexedDB only, never synced, exported or uploaded; Delete face removes it. PASS

## Design
- `js/facetex.js` (pure): `delaunay`, `faceTriangles`, `warp`, `feather`, `colourMatch`, `ssim`.
- `js/facestore.js`: `saveFace`, `loadFace`, `deleteFace` (AES-GCM, HKDF from the device key).
- `js/facefit.js`: `hairFeatures`, `pickHair`.
- Worker: hair mask alongside landmarks. View: face texture baked over the tinted skin.
