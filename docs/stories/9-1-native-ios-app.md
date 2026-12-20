# Story 9.1: Native iOS app (Swift rewrite), first release

Status: paused (features first)

## Story
As a student on an iPhone, I want a native app (SwiftUI, not a web page) that drafts my bodice and skirt blocks from
my measurements, step by step, so it feels and works like an iOS app, offline, with no browser.

## Acceptance Criteria
1. **Native.** SwiftUI app in `ios/` of this repository (XcodeGen `project.yml`), iOS 17+, iPhone and iPad, portrait
   and landscape. No web view.
2. **Drafting engine in Swift** (`BodiceKit` Swift package): the basic bodice block and the basic skirt block with its
   waist band, ported from `js/calc.js` and `js/skirt.js`. The same numbers: a golden file made from the web engine
   (`ios/BodiceKit/Tests/Golden/*.json`, several sizes) must match to 1e-9".
3. **Fractions** as the notes write them (35 4/8), parsing inches, fractions and cm/mm like the web app.
4. **Screens:** Measure (fields, garment, profiles), Steps (every step with its calculation lines), Pattern (drawn
   to scale with SwiftUI Canvas, step-through, zoom), Export (PDF fit-to-page and tiled 1:1, PNG, DXF-AAMA, share
   sheet, print).
5. **Profiles** kept on the device (JSON in Application Support, file protection complete).
6. **Builds on CI:** GitHub Actions macOS runner, XcodeGen, `xcodebuild test` (unit tests incl. golden match) and an
   unsigned IPA artifact.
7. Later releases (separate stories): the style library, 3D (SceneKit), face match (Vision), notes ebook.

## Decision
"after everything, do a separate native ios app" → "Full Swift rewrite". Same repository ("use basic_bodice repo only").
