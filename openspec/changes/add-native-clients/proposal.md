## Why
Story 9.10 (docs/stories/9-10-native-clients-and-advanced.md). The native app keeps one profile. The web app keeps every client with a next fitting and notes, shares measurements by link, and has the curve settings and the measurement table. The user asked for every web feature the native app lacks.

## What Changes
- Many clients, each with their own measurements, style, options, look, matched face, next fitting and notes.
- Share links made and read as the web's.
- Measure › Advanced: curves, the measurement table, Reset to Size 8.
- A measurement over 120 inches is refused, as on the web.

## Constitution check
- I: no class notes; a client's own notes stay on the iPhone and are never in a share link.
- II: the web's `js/` is unchanged; `clients.json` holds the port to the web's answers.
- III: the curve settings are the web's, with its standard values and limits.
- IV: portrait and landscape; everything works offline.
- V: one JSON file; no new dependency.
- VI: each client's face is kept under the same key, in their own files; no face is shared, copied or exported.

## Impact
- `ios/BodiceKit/Sources/BodiceKit/Clients.swift` (new), `scripts/ios-golden.mjs`, `Golden/clients.json`; `ios/BodiceBlock/{ProfileStore,DraftModel,ClientsView,AdvancedView,MeasureView,FaceStore,PersonModel,PersonView,BodiceBlockApp}.swift`; tests; native 1.5.0 (build 7).
- Archive after `fix-native-matched-face`.
