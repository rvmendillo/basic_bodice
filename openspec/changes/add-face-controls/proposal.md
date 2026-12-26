## Why
The user asked to use Blender's face controls in both the web app and the native app (story 10.5).

## What Changes
- **Shapes:** `scripts/arkit-shapes.py` builds the 52 ARKit face shapes in Blender (bpy 5.x): Hook modifiers on face points, applied as shape keys, with the Right shapes mirrored from the Left. They are saved as `assets/arkit.bin`.
- **Web:** three.js morph targets on the skin, brows and lashes. Expressions, 52 sliders kept with the profile, and Copy my face live (MediaPipe blendshapes, on the device).
- **Native:** FaceKit `parseShapes`, `withShapes`, ARKit-named `EXPRESSIONS` and `arkitName`. Expressions and face controls, and Copy my face live through ARKit face tracking, with the mesh updated a few times a second.

## Impact
- Web: `js/avatar.js`, `js/view3d.js`, `js/facelive.js`, `js/faceworker.js`, `js/look.js`, `js/app.js`, `index.html`.
- Native: `FaceKit/FaceDetail.swift`, `PersonModel.swift`, `PersonStage.swift`, `PersonView.swift`, `FaceControls.swift`.
- New asset: `assets/arkit.bin` (65 KB).
