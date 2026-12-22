## Why
Story 9.2 (docs/stories/9-2-native-passkeys.md). The native app cannot use the web passkeys without an Apple Team ID, and the user has none ("i dont have team id"). The user chose "Own Face ID key (Recommended)".

## What Changes
- The native app makes its own Face ID key (Secure Enclave, P-256) and a registration request in the web's own format, approved on the web like a new device.
- A Notes tab opens the class notes with Face ID: the app's entry, then the notes part.
- The web accepts the place "iOS app".
- Test vectors are shared by the web and Swift tests.

## Constitution check
- I: only ciphertext is fetched and cached. The key to the notes lives in memory only. The vectors use made-up notes.
- II: the web change is tested to 100%; the Swift code has its own tests in CI.
- III: no drafting changes.
- IV: the native app works offline once the files are cached, in portrait and landscape.
- V: Mobile M1 and M9: the key never leaves the Secure Enclave, only Face ID uses it, and the Keychain holds items for this device only. The approval can be revoked on the web. HTTPS only.
- VI: no face data.

## Impact
- `js/faceid.js`, `scripts/ios-vault-golden.mjs` (new), `ios/BodiceKit` (the NotesKit target), `ios/BodiceBlock`, `ios/project.yml`, `.github/workflows/ios.yml`, tests, docs.
