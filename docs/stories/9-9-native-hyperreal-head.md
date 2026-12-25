# Story 9.9: A hyperreal head in the native app

Status: in-progress

## Story
As someone matching my face in the native app, I want the rest of my head to look real too: a finer face shape from the scan, skin that is lit like skin, and my own hair and eye colours, so the 3D person looks like me and not like a mask on a stock head.

Decisions:
- The user asked "is that already hyperrealistic". The answer: the face shape and pixels are theirs; the hair, eyes, mesh detail and lighting are not yet.
- Then the user asked: "do it first and implement all features".
- Expressions are made from the avatar's own face changes (it has no expression shapes); the user asked to continue implementing them.

## Acceptance Criteria
1. **A denser head from the scan.**
   - With a TrueDepth scan, each head triangle is split in four.
   - The face's front is moved onto the scanned surface, within 4 mm, fading out at the scan's edge.
   - The surface is kept with the face, lined up on the 468 face points, so it follows later measurement changes.
2. **Skin lit as skin.**
   - In the 3D view the skin uses its own material (Skin.metal): roughness 0.5, specular 0.35, and a little warm light coming back out of the skin, most at its turning edges.
   - The CPU render wraps the light past the shadow line, red furthest.
   - The pixel check keeps the plain lighting, so parity with the web holds.
3. **Hair from the photo.**
   - The chosen hairstyle's texture is coloured from the photo where the hair mask shows it.
   - Its strands' own light and dark are kept, and the rest takes the photo hair's mean colour.
   - It is worn only with the hairstyle it was made for.
4. **Eyes from the photo.**
   - The irises (MediaPipe's iris points) are baked from the photo onto the eye texture; the rest of the eye stays as it was.
5. **Kept and deleted together.**
   - The hair and eye textures and the scanned surface are sealed on the phone with the face, as a separate file (`me-extras.bin`, AAD "me:extras").
   - Delete face removes them.
   - A face kept before 1.5.0 still loads.

6. **Expressions.**
   - 3D has an Expression picker: Neutral, Smile, Surprised, Frown.
   - Each adds face changes on top of the face's own (within −1…1), for showing only; the look keeps its values.

## Tasks
- [x] FaceKit: `refineMesh`, `displaceToScan`, `photoPart`, `irisMask`, `packExtras`/`unpackExtras`, skin lighting in `renderMeshes` (Linux: 29 tests green), `EXPRESSIONS`/`withExpression`.
- [x] App: extras in the match and the store, the scene, Skin.metal; store test extended.
- [ ] CI green; native 1.5.0 (6); docs.
- [ ] On the user's iPhone: a scan shows the finer face; the hair and eyes take the photo's colours; the skin looks soft.
