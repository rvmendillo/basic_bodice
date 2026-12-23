# Design

## Context
- The authenticator code (TOTP) is a per-way-in flag (`code`) in the users file. Its key (`totp`) is sealed under the notes' data key.
- Before this change only the class notes checked it (`unlockNotes`: `needsCode`, `vaultTotp`, `checkCode`). The lock screen opened the app with Face ID alone.
- The lock screen's face check (`faceBoth`) already yields the notes' PRF secret, and `notesKeyFromPrf` opens the data key with it.

## Goals / Non-Goals

**Goals:**
- When this device's way in needs the code, the lock screen asks for it and checks it before anything opens or is made.
- The notes do not ask again in the same session.
- Restore after a data clear asks for it too.

**Non-Goals:**
- Checking the code on the app lock's own passphrase path. Without the passkey there is no data key, so the notes still ask after such an unlock.
- Making the code part of the key. The code server (1.13) remains that option.

## Decisions
- The field shows only for the ways in of this device that need the code (`approvals.mine` with `needsCode`). An empty field stops before Face ID, so no face check is wasted.
- The check comes right after `faceBoth`, with that same face check: `notesKeyFromPrf` → `vaultTotp` → `checkCode`. A way in the lock screen cannot open (a required PIN, a code server) passes here and is checked by the notes as before.
- `lockCodeChecked` (in memory) lets `unlockNotes('pre')` skip the code. A relock reloads the page, which clears it.
- Restore: `restoreHere` gives the data key, so the code is checked before the rebound entry is kept and before the app lock is made.

## Risks / Trade-offs
- The check is local (a second factor in the app, not a cryptographic wrap), the same strength as the notes' existing check.
- The passphrase path is documented as not checked on the lock screen.
