## Why
Story 10.12 (docs/stories/10-12-shared-token-face-restore.md). In Safari, the user's iPhone with a registered Face ID opened on "Register this device". Safari removes a site's storage after 7 days of use without a visit (and on Clear History and Website Data), so the browser had a new device ID, and its approval could not be opened. A restore copy existed only with a PIN. The user asked to "use this classic token instead … and enable for all devices" and "if device id not matches, update using the github classic token".

## What Changes
- About › Publishing: a classic token (`ghp_…`) is accepted, with a warning. "Share with every approved device" puts the token in the users file, encrypted under the notes' data key, and publishes the file. "Stop sharing the token" takes it out.
- Every device that opens the notes publishes with its person's token or the shared one.
- After each Face ID unlock, a device gives its entry a restore copy without a PIN (the passkey's secret alone), with its app's place, and publishes it. It also publishes an approval moved to it by a restore.
- The lock screen of a browser with a new device ID restores it with Face ID alone (a PIN only when the copy has one). Only this app's entry of the passkey is restored, never the other app's.
- Match my face's UI moves to `js/facematch.js`, loaded on first use, so the shell stays within 320 KB.

## Constitution check
- I: the token is in the users file only as AES-256-GCM ciphertext under a key derived from the notes' data key. Nothing of the notes is plain.
- II: the new code is tested to 100% of lines and functions (unit and browser).
- IV: no new host or script. CSP `connect-src` already has `https://api.github.com`.
- V: the trade-offs are the user's explicit choice and are documented, with safer options offered:
  - the shared token can be read by every approved person;
  - a classic token reaches every repository;
  - the synced passkey alone restores a PIN-less entry.
  The base check before any write still holds, so the change fails closed.
- VI: no face data is stored or sent by this change. Match my face only moves to its own file.

## Impact
- `js/publish.js`, `js/vault.js`, `js/faceid.js`, `js/app.js`, `js/facematch.js` (new, moved), `js/offline.js`, `index.html`.
- Tests: `tests/publish.test.mjs`, `tests/passkeyclean.test.mjs`, `tests/e2e/run.mjs`.
- Docs.
