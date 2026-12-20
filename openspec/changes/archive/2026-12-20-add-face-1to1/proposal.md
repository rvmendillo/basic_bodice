## Why
User requests: "i want 1:1 face matching", "make face 100% precision and accuracy", "you can do a geometry check on face as well". Story 7.3; Spec Kit feature `specs/005-face-1to1`. Constitution: II, IV, V, VI.

## What Changes
- An exact warp puts every face point where the photo has it; the photo is baked on that shape.
- The warp is stored encrypted with the face texture.
- The checker adds face geometry checks.

## Impact
js/facefit.js, js/facestore.js, js/avatar.js, js/drapeworker.js, js/view3d.js, js/app.js, tests, docs.
