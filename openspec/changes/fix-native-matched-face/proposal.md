## Why
Story 9.9 (docs/stories/9-9-native-matched-face-fixes.md). The review of story 9.8 left one decision and three deferred findings about a matched face: Reset gave neither the matched face nor the model's, side views could leave the nose's colour on the far cheek, a good scan could miss the line-up limit, and each change laid the whole 2048-pixel face again.

## What Changes
- The matched slider values are kept, encrypted, with the face; **Back to my matched face** puts them back.
- A scan's view gives nothing to what it cannot see, and is snapped to its own face points; the line-up limit is 1 cm.
- The skin with the face on it is kept in memory between changes that do not touch it; a kept face is compressed with LZ4 (zlib is still read).

## Constitution check
- I: no notes content.
- II: the web's `js/` is unchanged; the new maths has its own tests.
- III: no drafting change.
- IV: the same controls in portrait and landscape.
- V: small and local.
- VI: only numbers are added to what is kept, encrypted under the same key and removed by Delete face. The kept skin is in memory only and let go with the face. Tests use faces rendered from the avatar.

## Impact
- `ios/BodiceKit/Sources/FaceKit/FaceViews.swift`; `ios/BodiceBlock/{FaceScan,FaceStore,LookView,PersonModel,PersonView}.swift`; tests; native 1.4.1 (build 6).
- Archive after `add-native-face-scan`.
