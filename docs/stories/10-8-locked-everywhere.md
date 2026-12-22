# Story 10.8: Locked on every device; approvals that update and survive a data clear

Status: done

## Story
As the owner, I want the app locked on any device that is not registered, approvals that update instead of piling up, unique names, older passkeys cleaned up, and a way back after Safari's website data is cleared, so that only my devices open the app and nothing gets stale.

## Acceptance Criteria
1. Once the users file lists approved devices, an unregistered device opens only on Register this device (approved devices listed; joining a device as its other app), also offline (kept on the device). With none approved, the app opens (first setup).
2. No "Class notes only" option when adding a user: every user locks the whole app.
3. A device approved again, or asking again (its device ID; an older entry of the same passkey with no device ID; the same app after a data clear: same passkey and place of the same device, or the same name and place), updates its entry in place.
4. Device, key and tag names are unique (any case); another app on a device is named after it with its place; a rename can fix an older duplicate.
5. Passkeys no entry uses are listed as retired and refused for an approval; About removes them from the passkey manager on request and confirm (signalUnknownCredential), never one an app lock on this device uses. Nothing is removed by itself, and signalAllAcceptedCredentials is not used (a list missing a passkey, offline or a stale file, would delete it).
6. An approval with a PIN keeps a restore copy (the passkey's secret and the PIN, no device secret); after a data clear, Face ID + the PIN restore it and bind it to the new device key; kept on the device until published.
7. The in-app authenticator code restored with its old secret, optional for every way in (the user's choice: keep Face ID, allow the code).
