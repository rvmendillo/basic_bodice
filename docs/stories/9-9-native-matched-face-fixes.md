# Story 9.9: The matched face, finished

Status: in-progress

## Story
As someone wearing my matched face in the native app, I want Reset to give my own face back, a scan's side views to land where they belong, and the sliders to answer quickly, so the closest face the app can make stays mine while I adjust it.

Decisions:
- From the review of story 9.8 (one decision and three deferred findings, `_bmad-output/plan-9-8-native-hyperreal-face.md`).
- The user asked: "after sending ipa implement everything", then "i mean all features unimplemented"; and "use bmad for new features as well".
- Reset: the review's recommended option, the matched values, because a 1:1 shape was measured on top of them.

## Acceptance Criteria
1. **Back to my matched face.** With a matched face worn, Customize › Face shows **Back to my matched face** in place of Reset the face. It puts the matched slider values back. They are kept encrypted with the face, and Delete face removes them.
2. **An older face still opens.** A face kept by native 1.4.0 or older opens as before. It has no kept values, so its button stays **Reset the face**.
3. **What a view cannot see.** In a scan, a part of the face hidden from a view (the far cheek behind the nose) takes no colour from it.
4. **Side views land on the face points.** Each view is moved, smoothly, so its own face points land where the avatar has them. The line-up limit is 1 cm: a camera this near shows a face in perspective, which alone puts it 3 to 5 mm off.
5. **Quicker.** A change that does not touch the skin or the face does not lay the 2048-pixel face again. Keeping a face compresses it with LZ4. A slider and the person always agree: a value left when iOS ends a drag without saying so is kept once the slider rests, and Back to my matched face lets go of it.
6. **A chosen photo is always answered** (the user, 24 Dec: "upload photo not working"). The photo is chosen on the Match my face sheet, so nothing has to open while the photos are closing. A photo that cannot be opened says why. A scan opens the sheet only once its camera has closed.
7. **Tests** for each of 1 to 6; CI `ios` green.

## Tasks (slices)
- [x] 9.9a: kept values, Reset, older faces
- [x] 9.9b: hidden parts, snapping, the 1 cm limit
- [x] 9.9c: the worn skin kept between changes, LZ4
- [ ] 9.9d: both BMAD reviews, docs, native 1.4.1 (build 6), CI green

## Device checklist
1. Scan your face, then look at it from the side: no nose colour on the far cheek, and the report says the texture came from 3 views.
2. Move a slider, then **Back to my matched face**: your face is back.
3. Sliders answer without a long wait.
