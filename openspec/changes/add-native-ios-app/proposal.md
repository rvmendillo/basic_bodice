## Why
User request: "do a separate native ios app" (Full Swift rewrite), in this repository. Story 9.1; Spec Kit feature `specs/004-native-ios`. Constitution: II, III, IV, V.

## What Changes
- A SwiftUI iOS app in `ios/` with a Swift drafting engine equal to the web engine (golden files).
- CI on macOS: tests and an unsigned IPA.

## Impact
ios/* (new), scripts/ios-golden.mjs (new), .github/workflows/ios.yml (new), docs.
