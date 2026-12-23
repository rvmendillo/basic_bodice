# Proposal

## Why
BMAD story 9.8 (`docs/stories/9-8-native-hyperreal-face.md`). The user asked "is there a better native script that can do hyperrealistic face like exact match pixel by pixel like the sims 4?" and chose all three upgrades: a TrueDepth face scan, a sharper face texture, and Sims-style face sliders.

Native 1.3.0 matches one photo from the front. It estimates the depth, and its face texture comes from a 720-px copy.

## What Changes
- **Sharper texture:** the face is baked from the full-resolution photo into its own 2048 × 2048 texture (FaceKit `bake`, `faceLayer`, `skinComposite`). The fit and the 1:1 warp keep the web's 720-px copy.
- **Face sliders:** Customize › Face sets the 30 face changes (−1…1), grouped by part, with Reset.
- **TrueDepth scan (Face ID iPhones):**
  - ARKit face tracking keeps a front view and two side views, each with its measured mesh, camera and light.
  - The front view is matched as a photo, and each face point's depth is read from the mesh (`headDepth` and `profileTargets` ported from `js/facecloud.js`) for the 1:1 warp's profile.
  - The texture is baked from the three views (`similarity3`, `bakeViews`) and evened out with ARKit's spherical harmonics (`shIrradiance`).
- Native 1.4.0.

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- `native-ios`: adds the sharper face texture, the face sliders and the TrueDepth scan with a measured profile.

## Impact
- **Code:** `ios/BodiceKit/Sources/FaceKit` (new `FaceDepth.swift` and `FaceViews.swift`; `FaceTex.swift`), `FaceKitTests`, `scripts/ios-face-golden.mjs`, and `ios/BodiceBlock` (`FaceScanView`, `LookView`, `FaceMatching`, `PersonModel`).
- **Dependencies:** ARKit, part of iOS. No new third-party code.
- **Constitution:**
  - VI: camera frames stay in memory on the iPhone and are dropped; nothing is uploaded; what is kept is as for a photo.
  - IV: portrait and landscape.
  - II: `js/` is unchanged.
