# Plan: story 10.13, the authenticator code on the lock screen (web 1.44.0)

Status: built
Story: docs/stories/10-13-lock-screen-code.md · Change: openspec/changes/lock-screen-code

## Intent
"ask authenticator code in lock screen if asked". When this device's way in has its Code switch on, the lock screen asks for the authenticator code with Face ID, not only the class notes.

## Approach
- `index.html`: `#lock-code-cell` (Authenticator code) in the Face ID group, before the PIN and the button.
- `js/app.js`, in `appLock`:
  - `codeWays` = this device's approvals that need the code (`needsCode`); the cell shows only then.
  - An empty field stops before Face ID (`CODE_FIRST`), and Enter in the field unlocks.
  - Right after `faceBoth`, in both Face ID paths, `lockCode`:
    1. opens the notes key with that face check (`notesKeyFromPrf`);
    2. opens the authenticator key (`vaultTotp`);
    3. checks the code (`checkCode`).
    A wrong code returns before anything is made: a new app lock (`makeLock`) or `openLock`.
  - `lockCodeChecked` lets `unlockNotes('pre')` skip the code that session; a relock reloads the page, which clears it.
- Tests: a browser test in the restore context:
  1. turn the code on (published with the shared token);
  2. reload: the lock screen asks;
  3. empty: Face ID is not asked;
  4. a wrong code is refused;
  5. the right code with Enter opens the app;
  6. the notes do not ask again;
  7. turn the code off.
- The committed users file test accepts the sealed `publish` field (1.43.0) and checks that no token is in plain text.

## Verification
- `npm run check`: 357 unit tests, 737 browser checks, 100% of lines and functions.
- `npm run e2e:pages`, budgets, docs, `openspec validate --all --strict`.

## Review Triage Log (inline adversarial and edge-case lenses; subagents unavailable until 25 Dec)
| # | Finding | Severity | Decision |
|---|---|---|---|
| 1 | The app lock's own passphrase path cannot check the code: no notes key without the passkey | medium | Documented. The class notes still ask for the code after a passphrase unlock. The owner's devices unlock with Face ID. |
| 2 | Ways in the lock screen cannot open (a required PIN, a code server) | low | They pass here, and the notes check them as before (story AC 5). |
| 3 | Guessing the code | low | Each try needs Face ID; codes come from the same 30-second window check as the notes'. |
| 4 | A wrong code after a device tile is picked could still make a new app lock | high | The check runs before `makeLock` / `openLock`. Tested: a wrong code keeps the app locked. |
| 6 | "Restore this device with Face ID" after a data clear opened the app without the code | high | Fixed: the restore asks for the code when the restored approval needs it; nothing is restored without it (tested). |
| 5 | Skipping the notes' check after the lock screen | low | Only for the notes opened with that face check (`pre`), in the same session; a relock reloads the page and clears the flag. |
