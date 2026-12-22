## Why
Story 10.1 (docs/stories/10-1-locked-app-whos-sewing.md): approved devices should open only with their own Face ID, start on Who's sewing, reuse the existing passkey, and treat Safari and the Home Screen app as one device.

## What Changes
- Startup reads the users file; an approved device always shows the lock screen with a tile per approved device and user.
- Face ID alone locks the app (request-approved entries too); approvals and registrations reuse the existing passkey; entries gain `cred`, `place`, `group`.

## Impact
- `js/faceid.js`, `js/vault.js`, `js/app.js`, `index.html`, `css/styles.css`, tests, docs.
