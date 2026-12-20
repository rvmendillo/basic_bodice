# Implementation Plan: Native iOS app

## Technical context
Swift 5.10+, SwiftUI, iOS 17; Swift package `BodiceKit` (pure: drafting, fractions, DXF, PDF geometry); app target
`BodiceBlock`; XcodeGen; GitHub Actions `macos-15`. Golden JSON written by `scripts/ios-golden.mjs` from `js/calc.js`
and `js/skirt.js`.

## Constitution Check (1.2.0)
- I (class notes private): the app has no notes in this release; nothing sealed is bundled. PASS
- II (100% tests): the web gate is unchanged; BodiceKit is covered by XCTest with golden files (coverage reported on CI). PASS
- III (class-notes accuracy): the Swift engine must equal the web engine on golden files. PASS
- IV (phone, offline, orientations): native, offline, portrait and landscape. PASS
- V (OWASP): no network; profiles with complete file protection. PASS
- VI (face photo stays on the phone): no face features in this release. PASS

## Design
`ios/project.yml`, `ios/BodiceKit/` (Package.swift, Sources: Fractions, Measurements, Bodice, Skirt, Steps, DXF),
`ios/BodiceBlock/` (App, Views: Measure, Steps, Pattern, Export; Store), `.github/workflows/ios.yml`.
