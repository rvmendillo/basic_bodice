# Design

## Context
- Native 1.3.0 (story 9.7) matches one photo, front on.
  - Depth is estimated: `exactFace` keeps each vertex's depth unless it is given a `depth` (the web gets one from the optional free server, `js/facecloud.js`).
  - The face texture is baked from a 720-px copy into the 1024-px skin.
- An iPhone with Face ID has a TrueDepth camera. ARKit face tracking gives, per frame, a 1220-vertex face mesh in metres, the face anchor's pose, the camera intrinsics, the image, and a light estimate (spherical harmonics).

## Goals / Non-Goals
**Goals:**
- A measured profile through the same `exactFace(depth:)` path the web uses.
- Face pixels from three sides, sharper and more evenly lit.
- Sliders to fine-tune.

**Non-Goals:**
- A full head or hair scan (the hair stays the hairstyle).
- A neural renderer (Apple's Persona is not open to apps).
- Uploads.
- The web (unchanged).

## Decisions
1. **Depth through the web's own code.** `headDepth` (depth buffer, nearest covered cell, far-off filter) and `profileTargets` (along the face's own front, offset to the fitted head) are ported line for line, with web goldens on the e2e's made-up head.
   - For ARKit, the mesh is projected with the frame's intrinsics; its depth goes to pixel units at the face's distance, so the same depth buffer reads each MediaPipe point.
   - Rejected: ARKit's own 1220-vertex topology mapped onto the avatar. It needs a second landmark map; the depth-at-points path reuses what is proven.
2. **Three views, registered in 3D.**
   - The front view's points (pixel position plus measured depth, back-projected) give scan-space points; a 3D similarity (Umeyama) takes the warped avatar's face points onto them.
   - The side views use the anchor's relative pose.
   - `bakeViews` runs the existing raster over each view, with weight = facing (dot of the normal and the way to the camera) × feather; the highest weight wins, as `bake` does.
3. **Gentle delighting.** Each texel is divided by the SH irradiance at its normal, normalised to the face's mean and clamped to 0.6–1.6, so shadows soften and the skin tone stays. Then the app's lights relight it.
4. **The sharper bake** reuses `bake` with W = H = 2048 and the source at up to 2048 px. The points are scaled from the 720 copy (same normalised points), so the geometry is unchanged.
5. **Sliders** are `look.face`, which the profile already stores, clamped −1…1 by `cleanLook`; FaceKit's `morph` applies them.

## Risks / Trade-offs
- **ARKit cannot run in CI** (no camera). → FaceKit's parts are tested on views rendered from the avatar at known poses, and the user checks the scan on device (story checklist).
- **Time-of-flight noise at the edges.** → The web's far-off filter, and points with no depth keep the estimated depth (`null`).
- **A 2048 texture is 16 MB in memory.** → One layer; the store compresses it.
