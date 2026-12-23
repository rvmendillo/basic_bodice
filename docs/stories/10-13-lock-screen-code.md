# Story 10.13: The lock screen asks for the authenticator code

Status: done

## Story
As the owner, when a device's way in needs the authenticator code, I want the lock screen to ask for it with Face ID, so the code guards the app itself and not only the class notes.

The user asked: "ask authenticator code in lock screen if asked".

## Acceptance Criteria
1. When this device's way in has its Code switch on (and the notes have an authenticator code), the lock screen shows **Authenticator code** above **Unlock with Face ID**.
2. With the field empty, Face ID is not asked: the message says to type the current code, and the field is focused. Enter in the field unlocks with Face ID.
3. Right after Face ID, the code is checked against the notes' authenticator key, opened with that same face check (no second prompt). A wrong code keeps the app locked: "Wrong authenticator code." Nothing is made or changed before the code is right (a new app lock for the device included).
4. The right code opens the app and empties the field. The class notes, opened with that face check, do not ask for the code again in that session. A relock (reload) forgets it.
5. After a data clear, **Restore this device with Face ID** asks for the code too when the restored approval needs it. Nothing is restored (no rebound entry, no new app lock) without the right code.
6. A way in whose code the lock screen cannot check (one with a required PIN, or a code server) is checked by the notes when they open, as before.
7. Tests: browser tests (code on, lock screen asks, empty, wrong, right with Enter, notes do not ask again; the same for a restore after a data clear; code off). 100% of lines and functions.

## Tasks
- [x] `index.html`: `#lock-code-cell` in the Face ID group, before the PIN and the button
- [x] `js/app.js`: the ways in that need the code (`needsCode`), the check after `faceBoth` in both Face ID paths (`notesKeyFromPrf`, `vaultTotp`, `checkCode`), the session flag for `unlockNotes('pre')`
- [x] Tests, docs (user guide, security, decisions, CHANGELOG), version 1.44.0

## Dev Notes
- The check is local, like the notes' (the authenticator key is sealed under the notes' data key, which the face check opens). It adds a second factor to the lock screen, and is not a cryptographic wrap. A code server (1.13) is the cryptographic option.
- OWASP: A07 (a second factor on the app's own lock when chosen); MASVS-AUTH.
