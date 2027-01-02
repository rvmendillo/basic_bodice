# Proposal

## Why
Story 11.8. The owner asked: "reuse passkey for github backup", and then "passkey can also upload backup". The backup on GitHub uses the passkey of the app lock already, but only after an unlock with Face ID, and the Studio's own file still asks for a passphrase.

## What Changes
- **One face check backs up to GitHub.** It gives the key of the backup and opens the shared GitHub token. Who came in with the passphrase is asked for Face ID once.
- **Studio › Settings › Save a backup** has **Back up to GitHub now**, with when the last one was made.
- **The Studio's file** opens with Face ID. A passphrase is optional.
- The app says **backup** everywhere, no longer copy.

Constitution: V (no new secret; a typed passphrase still goes through Argon2id; nothing in plain text), VI (the face and its photo stay out), VII (the Studio's records leave the phone only encrypted), II (tests).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `own-copies`: the passkey is all it takes; who came in with the passphrase.
- `studio-data`: what opens the Studio's backup file.

## Impact
- `js/app.js`, `js/owncopy.js`, `js/studio/backup.js`, `js/studio/devices-ui.js`, `index.html`; texts in `js/copies.js`.
- The Studio's file gets a version 3: a passkey, no passphrase. Versions before 1.57.0 say that the app needs an update. With a passphrase it stays version 2.
- No change to the backups on GitHub, to the lock, the passkeys or the users file.
