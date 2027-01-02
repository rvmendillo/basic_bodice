---
title: 'One passkey for every backup'
type: feature
ticket: '11-8-one-passkey-for-every-backup'
created: '2027-01-02'
status: in-progress
baseline_revision: 'ecc753d1e667c6228787024f235b9c9d0fe46e65'
route: 'oneshot'
route_source: 'pinned'
risk: 'medium'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['openspec/changes/one-passkey-for-every-backup/specs/own-copies/spec.md', 'openspec/changes/one-passkey-for-every-backup/specs/studio-data/spec.md', 'docs/studio/backup.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The owner asked to "reuse passkey for github backup" and that the "passkey can also upload backup". The backup on GitHub uses the passkey of the app lock only after an unlock with Face ID, its token is opened on the lock screen only, and the Studio's file asks for a passphrase.

**Approach:** One face check with the passkey that opens the app is all a backup needs: it gives the key, and opens the shared GitHub token. The Studio's page Save a backup has Back up to GitHub now, and its file opens with Face ID, a passphrase being optional.

</frozen-after-approval>

## Implementation Notes

- Ships with story 11.7 as 1.57.0.
- `lockPasskey()` in `js/app.js` is the one place that asks. What it gives is kept in memory only, like the secrets of the lock screen.
- Where a way in needs the authenticator code, the later face check does not open the token: the code is asked for by the lock screen and the notes.
- A second person on the phone has the phone's passkey in their lock too, so they can have a backup as well. That is the trust limit that is written in `docs/security.md`.

## Verification

**Commands:**
- `node --test tests/studio-backup.test.mjs tests/copies.test.mjs` -- expected: all pass
- `E2E_PART=copies node tests/e2e/run.mjs` -- expected: 0 failed
- `npm run check` -- expected: 100% of lines and functions of `js/`
