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

7. **Same branding as the web.**
   - Asked: "it should have same branding" and "but use native and improved libraries".
   - App icon rendered from `icons/logo.svg` (`icons/icon-1024.png`, copied into the asset catalog by `ios/scripts/brand.sh`, since images live only in `icons/`).
   - `AccentColor` = the web's `--blue` (#0062cc light, #0a84ff dark); a vector `Logo` image; the brand card on Measure in SwiftUI.

## Tasks
- [x] FaceKit: `refineMesh`, `displaceToScan`, `photoPart`, `irisMask`, `packExtras`/`unpackExtras`, skin lighting in `renderMeshes` (Linux: 29 tests green), `EXPRESSIONS`/`withExpression`.
- [x] App: extras in the match and the store, the scene, Skin.metal; store test extended.
- [ ] CI green; native 1.5.0 (6); docs.
- [ ] On the user's iPhone: a scan shows the finer face; the hair and eyes take the photo's colours; the skin looks soft.

## Review Triage Log
Full BMAD code review: 4 reviewers (blind hunter, edge-case hunter, verification gap, intent alignment) on `7e7a440..HEAD` plus the branding work.

| Finding | Decision |
|---------|----------|
| A library photo during a running match left "Reading your photo…" forever | Patched: says a match is running |
| A photo read finishing after the sheet closed reopened it | Patched: generation check |
| The sheet asked for while the photo picker closes can be dropped (the reported "nothing happens") | Patched: opens after the picker has gone |
| A scan made while the person loads did nothing | Patched: the sheet opens and says why |
| No test for the reported bug | Patched: UI test with an unreadable photo; `onPicked` required |
| `irisMask` crashed with irises off the photo | Patched, tested |
| A corrupt kept scan crashed every rebuild | Patched: `unpackExtras` and `displaceToScan` check indices; tested |
| `depthAtPoints` crashed with no points | Patched |
| Photo hair baked onto a hairstyle the photo did not show | Patched: only when the photo's hairstyle was found |
| Photo eyes hid a later eye colour choice | Patched: worn only while the matched colour is kept |
| Reset the face erased the match | Patched: back to the matched values |
| The scan pulled expressions back to neutral | Patched: no scan detail while an expression is shown |
| The whole body was refined | Patched: only the head above the neck |
| A scan whose line-up failed lost the 2048 bake | Patched: the 2048 copy is always made |
| Privacy texts said nothing is saved | Patched: they say what is kept, encrypted |
| Camera access off: the scan waited forever | Patched: says how to turn it on |
| Skin glow in shadow | Patched: smaller emitted term |
| Local builds without the icon | Patched: XcodeGen `preGenCommand` runs `brand.sh` |
| `FaceSession.matchScan` has no test of a closed sheet | Kept: same generation check as `match`, which is tested through the UI |
| ARKit capture, Skin.metal and realism need a Face ID iPhone | Kept: the user's on-device checklist |
| Non-square bake in `faceLayer` | Kept: every bake here is square |
| App icon alpha | Kept: `icon-1024.png` is RGB with no alpha (checked) |

