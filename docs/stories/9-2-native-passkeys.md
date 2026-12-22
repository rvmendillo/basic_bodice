# Story 9.2: The native app opens the class notes with its own Face ID key

Status: in-progress

## Story
As someone with an approved device, I want the native app to open the same class notes with Face ID, without an Apple Team ID, so I can read them in the native app as well as on the web.

## Why not the web passkeys
A native app can use the web app's passkeys only with the Associated Domains entitlement (`webcredentials:rvmendillo.github.io`). That needs an Apple Developer Team ID. The user has none: "i dont have team id". The user's answer was "Own Face ID key (Recommended)".

## Acceptance Criteria
1. The native app makes its own P-256 key in the iPhone's Secure Enclave. Only Face ID can use it (`.biometryCurrentSet`), on this iPhone only. A request id and a device id are kept in the Keychain (this device only).
2. **Register** shows a request code in the web app's own format (`BBREQ1.`: id, name, owner, the public key, the date, the device id, place "iOS app"), with Copy and Share. It is approved like any device on an approved device (Class notes › Approve a registration), with no passkey and no server.
3. **Notes:**
   - fetches the users file and the notes part from the site, and keeps only the ciphertext for offline use (Application Support, complete file protection);
   - Face ID opens this app's entry (ECDH with the approval's key), then the notes part;
   - shows the typed notes (Markdown) and the photos.
   The key to the notes is kept in memory only, and dropped when the app goes to the background.
4. Removing the entry on the web takes the notes away after the next refresh: the app says it is no longer approved.
5. The web app accepts the place "iOS app" and shows it. It never offers WebAuthn for such an entry.
6. Test vectors (`scripts/ios-vault-golden.mjs`, made-up notes) are opened by both the web code (`npm test`) and the Swift code (`swift test`). A wrong key and a tampered part are refused.
7. Install without a Team ID: sideload the unsigned IPA from CI with a free Apple ID (AltStore/SideStore or Sideloadly), re-signed every 7 days.

## Tasks
- [ ] `js/faceid.js`: place "iOS app" in `readRequest`; tests
- [ ] `scripts/ios-vault-golden.mjs` and the vectors in `ios/BodiceKit/Tests/NotesKitTests/Vault`
- [ ] `ios/BodiceKit`: the NotesKit target (`Vault.swift`), with its tests
- [ ] `ios/BodiceBlock`: `DeviceKey.swift`, `NotesStore.swift`, `NotesView.swift`, and a Notes tab; `project.yml` (NotesKit, `NSFaceIDUsageDescription`, 1.1.0)
- [ ] `.github/workflows/ios.yml` path filters; docs (user guide, security, decisions, CHANGELOG); web 1.42.0
