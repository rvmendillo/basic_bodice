## 1. Implementation
- [x] 1.1 three.js vendored (with OrbitControls), hash pinned, loaded only with the 3D view
- [x] 1.2 scripts/avatar.py: Anny's body with ten measured shape targets and an arm mask (assets/avatar.bin, binary, no glTF loader needed)
- [x] 1.3 js/avatar.js: parse, solve the targets for a profile's measurements, morph
- [x] 1.4 js/drape.js: mesh the pieces (darts cut out), mirror, sew, PBD with tethers and a body distance field; js/drapeworker.js
- [x] 1.5 js/view3d.js and the 3D sheet: Front/Side/Back, colours, seams; portrait and landscape
- [x] 1.6 Unit tests (three figures, worker), e2e (WebGL pixels, controls, axe, landscape), performance budget
- [x] 1.7 npm run check at 100%; deploy check
