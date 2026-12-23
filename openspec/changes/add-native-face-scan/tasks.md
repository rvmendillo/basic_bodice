# Tasks

## 1. Sharper texture and sliders (9.8a)

- [ ] 1.1 FaceKit: `faceLayer`/`skinComposite` for a layer larger than the skin (skin scaled up); test that a 2048 bake of a sharp pattern beats a 720 one
- [ ] 1.2 App: bake from the full-resolution upright photo (≤ 2048) into 2048 × 2048; the store keeps it
- [ ] 1.3 Customize › Face: 30 sliders grouped by part, Reset, the 1:1 note; a UI test that moves one

## 2. FaceKit for the scan (9.8b)

- [ ] 2.1 Port `twoPoint`, `headDepth` (as `depthAtPoints` plus the FLAME wrapper) and `profileTargets` from `js/facecloud.js`; goldens from `scripts/ios-face-golden.mjs` on the e2e's made-up head
- [ ] 2.2 `similarity3` (Umeyama), `bakeViews` (any projection, facing weights, highest wins), `shIrradiance` and delight; tests on views rendered from the avatar at known poses

## 3. The scan (9.8b)

- [ ] 3.1 `FaceScanView`: ARKit face tracking with a guide, three keyframes (front, left, right), frames in memory only
- [ ] 3.2 The pipeline: the front view → points, fit, depth at points → `profileTargets` → `exactFace(depth:)` with the profile check; the texture from the three views, delit
- [ ] 3.3 Shown only on Face ID iPhones; NSCameraUsageDescription wording

## 4. Docs and release

- [ ] 4.1 User guide, CHANGELOG (Native 1.4.0), decisions, security; story checklist
- [ ] 4.2 Native 1.4.0 (build 5); CI green; `openspec validate --all --strict`; `npm run check` at 100% (web unchanged)

## Workflow follow-up

- Archive with `openspec-archive-change add-native-face-scan` once native 1.4.0 is green and the user has checked the scan.
