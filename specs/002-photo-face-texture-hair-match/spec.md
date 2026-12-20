# Feature Specification: Photo face texture and hairstyle match

**Feature Branch**: `claude/elegant-hypatia-p824w3` | **Created**: 2026-12-20 | **Status**: In progress | **Story**: 7.2

## User Scenarios
1. **Wear my face (P1).** Given a matched front-facing photo, when I use it, the 3D face shows my face from the photo.
2. **Pixel checker (P1).** The checker shows the pixel likeness of the rendered face to the photo.
3. **My hairstyle (P2).** The nearest hairstyle and the hair colour are chosen; I can change them.
4. **Delete face (P1).** "Delete face" removes the stored texture.

## Requirements
- FR-001 Warp the photo's face onto the face texture over the landmark triangles; feather and colour-match.
- FR-002 Pixel likeness (SSIM) of the rendered face against the photo.
- FR-003 Hair mask on the device; nearest of 9 styles and the hair colour.
- FR-004 Face texture encrypted under the device key in IndexedDB; never synced, exported or uploaded.
- FR-005 All files served by the site, loaded on first use, cached.

## Success Criteria
- SC-001 A face rendered from the avatar matches Good, with SSIM at least 0.6 on the face.
- SC-002 IndexedDB holds no plain image.
