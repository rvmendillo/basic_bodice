## Why
Story 10.4 (docs/stories/10-4-face-id-backups.md): backups needed a passphrase and were never automatic.

## What Changes
- Face ID backups (key from the lock's PRF secret), automatic snapshots (last 10), Save the latest to Files, restore with Face ID.

## Impact
- `js/backup.js`, `js/app.js`, `index.html`, tests, docs.
