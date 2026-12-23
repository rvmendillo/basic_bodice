# Plan: story 10.12, one token for every approved device and Face ID restore (web 1.43.0)

Status: built
Story: docs/stories/10-12-shared-token-face-restore.md · Change: openspec/changes/share-token-face-restore · Baseline: ec36ad3

## Intent
The user's report: Safari on the iPhone whose Face ID is registered opens on Register this device. Their requests:
- "allow github token for updating users vault";
- "use this classic token instead … and enable for all devices";
- "if device id not matches, update using the github classic token".

## Diagnosis
- The live users file has RV (Home Screen app, no place), Tintin, and RV (Browser) (place Browser, group RV, request-approved, device ID loJp…).
- None of the entries has a restore copy (`rescue`). A copy was made only with a PIN.
- Safari clears a site's script-writable storage after 7 days of use without a visit (WebKit ITP). So the browser's device key and sealed registration key were gone: a new device ID, and the entry could not be opened. The lock screen correctly offered only Register.

## Approach
1. `js/publish.js`:
   - classic tokens accepted, with a warning;
   - `shareToken`/`sharedToken` (AES-256-GCM under HKDF(notes data key), AAD "publish");
   - `keepToken`, `setShared` and `fixUsers`, moved out of the shell.
2. `js/vault.js`:
   - `restore` (a copy without a PIN) validated;
   - the `restore` change (only for passkeys with no PIN, no server, not a key);
   - a PIN removes the copy;
   - `publish` validated.
3. `js/faceid.js`:
   - `restorable` counts `restore`;
   - `wantsRestore`;
   - `entryForHere` (this app's entry: the same place, else the only one with none);
   - `restoreHere` with Face ID alone (the PIN only for a `rescue` copy).
4. `js/app.js`:
   - About › Publishing: share switch (on by default) and Stop sharing;
   - `canPublish`/`publishHere` with the shared token;
   - `maintainUsers` after each Face ID unlock (adds the copy; publishes a restore's move);
   - lock screen: no PIN field unless needed;
   - Match my face loaded on demand (`js/facematch.js`), so the shell stays within 320 KB.
5. The live users file: the user's classic token shared, encrypted, with the passphrase's data key. A script reads the token and the passphrase from the environment only. It checks that neither is in the output, that the token opens again, and that nothing else changed.

## Order for the user's devices
1. After the deploy, open the Home Screen app and unlock with Face ID. RV gets its restore copy, published with the shared token.
2. Open Safari and tap Restore this device with Face ID. RV (Browser) moves to Safari's new device ID, published by itself.

## Verification
- `npm run check`: lint, unit, e2e, 100% lines and functions.
- `npm run e2e:pages`; `tests/perf/budgets.test.mjs` (shell 317.5 KB, within 320); `tests/docs.test.mjs`.
- `openspec validate --all --strict`.
- The live file after seeding: recipients unchanged, `publish` present, the token not in plain text.

## Review Triage Log (inline adversarial and edge-case lenses; subagents unavailable until 25 Dec)
| # | Finding | Severity | Decision |
|---|---|---|---|
| 1 | Restore could bind the Home Screen app's entry to Safari (the 1.39.1 code took the first entry of the passkey) | high | Fixed: `entryForHere` picks this app's entry only. Unit test: only the other app's entry, refused. |
| 2 | `maintainUsers` read the users file from boot, without the restore just made, so the move would not publish | high | Fixed: it reads `withRebound(raw)` at the unlock. Browser test: the move is published at once. |
| 3 | `maintainUsers` started before `enterAs`, so `tokenOwner()` was not set yet | medium | Fixed: it runs after `enterAs`. |
| 4 | A restore copy without a PIN on an entry with a PIN would bypass the PIN | high | `wantsRestore` refuses entries with a PIN or a code server. The `restore` change refuses them too. A rewrap or convert with a PIN drops the copy. Unit tested. |
| 5 | Older cached app versions reject unknown recipient fields | high | Checked: the validators read only known fields, and `changeVault` spreads the rest. `restore` and `publish` pass and are kept. |
| 6 | An older version setting a PIN keeps a `restore` copy (it does not know to drop it) | low | Accepted: the device updates on its next start; the new version drops it at the next PIN change. Noted. |
| 7 | The shared token can be read by every approved person, and by a removed device that kept the data key | medium | User's choice. Documented (security.md, About help). The advice is to revoke the token when a device or person is removed. |
| 8 | The same passkey in Safari on another Apple device takes over the Browser entry (ping-pong) | low | Accepted, documented. A PIN keeps "one approval per device". |
| 9 | The shell went over 320 KB (321.27) | medium | Fixed: Match my face's UI moved to `js/facematch.js` (in the face offline package), and the publishing logic moved to `js/publish.js`. Now 317.5 KB. |
| 10 | The token sits in this conversation's history | medium | Told the user: replace it with a fine-grained token (About › Publishing) and revoke the classic one. |
