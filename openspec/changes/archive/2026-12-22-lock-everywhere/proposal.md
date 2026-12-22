## Why
Story 10.8 (docs/stories/10-8-locked-everywhere.md): the owner asked for the app to lock on unregistered devices, no notes-only option, approvals that update, unique names, older passkeys removed, and a way back after website data is cleared.

## What Changes
- Register-only lock once devices are approved; no notes-only users; approvals update in place; unique names; retired passkeys and the WebAuthn Signal API; a restore copy (Face ID + PIN) for a data clear; the authenticator code restored (optional).

## Impact
- `js/app.js`, `js/faceid.js`, `js/vault.js`, `index.html`, `scripts/notes-approve.mjs`, `notes/users.enc.json`, tests, docs.
