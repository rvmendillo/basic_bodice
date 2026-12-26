# Story 10.5: Face controls from Blender (web 1.47.0, native 1.7.0)

Status: in-review

## Acceptance criteria
1. Blender (bpy 5.3) builds the 52 ARKit face shapes: Hook modifiers applied as shape keys, with the Right shapes mirrored from the Left. They are saved in `assets/arkit.bin`.
2. The web app and the native app offer the same 8 expressions and a slider for each of the 52 shapes. Reset puts them back.
3. Copy my face live: MediaPipe blendshapes on the web, ARKit face tracking natively. No frame is kept.

## Review Triage Log (inline adversarial and edge-case pass)
- **Patched:**
  - the header was padded outside its length, which broke reading the file;
  - the hooks had no vertices, so the shapes moved nothing;
  - the empty's matrix was stale, so the hooks pulled by about 50 cm;
  - the Left/Right sides were asymmetric, so the Right shapes are now mirrored from the Left;
  - `jawLeft` and `mouthLeft` are directions, not sides, so they are excluded from the mirror;
  - the e2e race on turning the camera off.
- **Kept:**
  - The person's lips are joined, so `jawOpen` stretches rather than parts the mouth. Teeth and a mouth inside come in the next story (reference video).
  - `tongueOut` moves nothing, because there is no tongue mesh yet.
  - Natively, a scanned face's denser head is not refined while the face is copied live, so every vertex follows.
- **Shapes checked by eye:** Blender renders of neutral, smile, jaw open, blink, surprised and pucker.
