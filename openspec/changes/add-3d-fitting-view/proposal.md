## Why
User request: a 3D view of the pattern on a realistic body and face, "a small version" of CLO3D and Style3D. Constitution: II, IV.

## What Changes
- New 3D tab: three.js (MIT, vendored and hash-pinned)
- A low-poly human avatar (CC0 MakeHuman-family assets) shaped by the profile's measurements
- The flat pattern pieces placed around the avatar, seams sewn and draped by a small position-based cloth solver

## Impact
vendor/three/, js/cloth.js, js/view3d.js, assets/avatar.glb, scripts/avatar.mjs, index.html, sw.js, tests.
