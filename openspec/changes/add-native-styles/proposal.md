## Why
Story 9.6 (docs/stories/9-6-native-styles.md). The user asked for all features in the native app ("all"), and chose "Full Swift port" for the styles.

## What Changes
- The style library ported to Swift (BodiceKit/Styles), with goldens from the web engine for every style.
- The style's own measurements are kept with the profile.
- The app's style picker, fields, steps, pattern and exports for styles.

## Constitution check
- I: no notes content; the goldens are drafted from measurements only.
- II: the web engine is unchanged. The Swift port is held to the web's numbers by goldens (1e-9").
- III: the styles follow the class notes as the web does; the goldens prove it is the same drafting.
- IV: portrait and landscape; offline.
- V: no new data leaves the device.
- VI: no face data.

## Impact
- `ios/BodiceKit/Sources/BodiceKit/Styles/*` (new), `Model.swift` (extra measurements), `scripts/ios-golden.mjs`, goldens, `ios/BodiceBlock/*`.
