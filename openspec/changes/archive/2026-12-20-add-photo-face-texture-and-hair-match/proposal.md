## Why
User request: "match the face pixel by pixel to produce hyperrealistic results, also if you can try to match hairstyle"; the face is kept "encrypted on phone". Story 7.2; Spec Kit feature `specs/002-photo-face-texture-hair-match`. Constitution: II, IV, V, VI (amended to 1.2.0).

## What Changes
- The photo's face is warped onto the person's face texture (piecewise affine over the face mesh), feathered and colour-matched.
- The checker adds a pixel likeness (SSIM) of the rendered face against the photo.
- Hairstyle matched from a hair mask (MediaPipe hair segmenter), with its colour.
- The face texture is kept encrypted under the device key in IndexedDB; "Delete face" removes it.

## Impact
js/facetex.js (new), js/facestore.js (new), js/facefit.js, js/faceworker.js, js/view3d.js, js/app.js, index.html, vendor/mediapipe/hair_segmenter.task, sw.js, js/offline.js, tests, docs.
