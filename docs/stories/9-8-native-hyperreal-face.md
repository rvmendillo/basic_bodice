# Story 9.8: A hyperreal face in the native app

Status: in-progress

## Story
As someone matching my face in the native app, I want the closest face the iPhone can make: its real depth, sharp pixels from every side, even lighting, and sliders to fine-tune it, so the 3D person looks like me.

Decisions:
- The user asked: "is there a better native script that can do hyperrealistic face like exact match pixel by pixel like the sims 4?"
- The answer given: The Sims 4 uses sliders and painted textures; it does not match photos.
- The user chose all three upgrades offered: "TrueDepth face scan (Recommended), Sharper face texture, Sims-style face sliders".

## Acceptance Criteria
1. **Sharper texture.**
   - The face from a photo is baked from the full-resolution photo (up to 2048 px) into its own 2048 × 2048 face texture.
   - The skin is scaled up under it.
   - The fit and the 1:1 warp still use the web's 720-px copy, so parity with the web holds.
   - A test shows the larger bake keeps more detail.
2. **Face sliders.**
   - Customize › Face has a slider (−1 to 1) for each of the 30 face changes, grouped by part of the face, with Reset.
   - A matched face sets them, and moving one changes the person at once.
   - With a 1:1 face worn, a note says the sliders change it from the matched shape.
3. **TrueDepth scan.** On an iPhone with Face ID, Match my face also offers **Scan with the Face ID camera**:
   - The user looks at the camera, then turns slowly left and right. The app keeps a front view and two side views.
   - Each view carries ARKit's measured face mesh, the camera and the light.
4. **Measured profile.**
   - The front view goes through the same pipeline as a photo.
   - Each face point's depth is read from the measured mesh (the web's `headDepth`/`profileTargets`, ported with goldens), so the 1:1 warp places every face point at its measured depth.
   - The checks add "Profile on the 3D face's (1:1)".
5. **Texture from three sides.**
   - The face texture is baked from the three views: each texel from the view that sees it most squarely, lined up in 3D on the face points.
   - The light is evened out with ARKit's light estimate (spherical harmonics), within limits.
6. **Privacy (constitution VI).**
   - Camera frames are used on the iPhone only, held in memory during the scan, and dropped when it ends.
   - Nothing is uploaded.
   - What is kept is as for a photo.
7. **Tests:**
   - the ports match the web's goldens;
   - multi-view baking and delighting are tested on views rendered from the avatar at known poses;
   - CI is green.

   The scan itself needs a Face ID iPhone; the user checks it on their device (checklist below).

## Tasks (slices)
- [ ] 9.8a: sharper texture and face sliders.
- [ ] 9.8b: FaceKit ports and new maths (`headDepth`, `profileTargets`, `similarity3`, `bakeViews`, `shIrradiance`) with tests; `FaceScanView` (ARKit); native 1.4.0.

## Device checklist (9.8b)
1. 3D › Customize › **Scan with the Face ID camera**: the guide asks you to look at the camera, then turn slowly left and right.
2. When it is done: the verdict is Good, every check ✓, including "Profile on the 3D face's (1:1)".
3. **Use this face** with Wear my face on: the person's face looks right from the front, the side and close up.
4. Delete face removes it.
