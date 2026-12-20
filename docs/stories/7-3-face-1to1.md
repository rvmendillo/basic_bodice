# Story 7.3: 1:1 face match, with a geometry check of the face

Status: done

## Story
As someone matching my face from a photo, I want the 3D face to match the photo 1:1 (every face point where the photo
has it) and a geometry check that proves the face mesh is sound, so the person really looks like me.

## Acceptance Criteria
1. **Exact shape.** After the 30-target fit, the head is warped (Gaussian RBF through the 468 face points, front view;
   depth kept) so every face point lands on the photo's point: worst error under 0.1 mm on a rendered test face.
2. **Rebake.** The photo texture is baked on the exact shape.
3. **Kept encrypted** (constitution VI): the warp offsets are packed (int16, 1/100 mm) and stored with the face texture,
   AES-GCM under the device key; Delete face removes both; never synced, exported or uploaded.
4. **Everywhere:** the 3D view, the drape and the pixel checker use the exact shape.
5. **Face geometry check** in the checker: landmark error after the warp (1:1 when < 0.5% of eye distance), no flipped
   triangles in the face, no self-crossing of the front outline, smooth warp (largest offset gradient bounded), the
   neck and back of the head unchanged; each shown as ✓/✗.
6. **Honest limits** stated: depth comes from one photo, so profile accuracy is estimated; lighting differs, so pixel
   likeness cannot be a literal 100%.
7. Unit tests (warp exact to 1e-4 m at the points, far vertices unchanged, pack/unpack, geometry checks) and e2e
   (rendered test face → 1:1, all checks ✓, stored encrypted, Delete face); `npm run check` 100%.

## Decision
"i want 1:1 face matching", "make face 100% precision and accuracy", "you can do a geometry check on face as well".
