## Why
The user asked to bring every score to 100. An outside review of the registration request scored it 62/100: no signature, no exact expiry, readable metadata, and mixed Base64 forms. Lighthouse mobile Performance was 98 (story 10.4).

## What Changes
- **Request v2:**
  - every field signed with ECDSA P-256, with `ts` and `exp` (7 days) and base64url throughout;
  - name, owner and place sealed to the approvers' key, which is published once in the users file with its private half sealed under the notes' key;
  - renewal with the same key;
  - v1 requests still read.
- **Lock screen text:** the page's own first lock text is the new-device message, so Lighthouse mobile Performance is 100.

## Impact
- Web: `js/faceid.js`, `js/vault.js`, `js/app.js`, `index.html`.
- Native: `NotesKit/Vault.swift`, `DeviceKey.swift`, `NotesStore.swift`, `NotesView.swift`.
- The users file gains `apk` and `ask` only. Approved devices are unaffected.
