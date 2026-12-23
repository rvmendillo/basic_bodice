# Story 10.12: One token for every approved device, and Face ID restores a browser after its data is cleared

Status: done

## Story
As the owner of the class notes, I want one GitHub token that every approved device can publish with, classic or fine-grained. I also want a browser whose website data was cleared to open again with my registered Face ID: its approval moves to its new device ID and is published by itself.

The user asked: "allow github token for updating users vault", "browser app not working on registered face id", then "use this classic token instead … and enable for all devices" and "if device id not matches, update using the github classic token". In Safari, the iPhone whose Face ID is registered opened on "Register this device".

## Cause
Safari removes a site's script-writable storage (IndexedDB, localStorage) after 7 days of use without a visit to that site (WebKit tracking prevention), and on Clear History and Website Data. The browser's device key and its sealed registration key went with it, so it had a new device ID. Its entry (RV (Browser), request-approved, bound to the old ID) could no longer be opened, and the lock screen offered only Register. The restore from 1.39.1 needs a restore copy, and a restore copy was made only with a PIN; these devices use Face ID alone.

## Acceptance Criteria
1. About › Publishing takes a fine-grained token (`github_pat_…`) or a classic token (`ghp_…`). Other `gh*_` tokens and anything else are refused. A classic token is accepted with a warning that it reaches every repository of its owner, and that a fine-grained token for this repository only is safer.
2. "Share with every approved device" is on by default. The token goes into the users file as `publish: { v, iv, data }`, encrypted with AES-256-GCM under HKDF-SHA-256 of the notes' data key (info "Basic Bodice Block GitHub token v1:shared", additional data "publish"). It is never in plain text. The users file is published at once with that token. With it off, the token is kept for the person only, as in 1.39.2. "Stop sharing the token" takes it out of the users file and publishes that.
3. Any device that opens the notes publishes with the person's own token, else the shared one. Each change to the users file publishes itself (`canPublish`).
4. After each Face ID unlock of the app, the device fixes and publishes what concerns it, with a token (shared, or the person's own):
   - its entry gets a restore copy without a PIN (`restore: { iv, wrapped }`, the data key under the passkey's PRF secret alone), with the place of the app it is on, when the entry has no PIN, no code server and no copy yet;
   - an approval moved here by a restore is published.
   With nothing to fix it is quiet. A move that could not be published says why, and is tried again at the next unlock.
5. On a browser not registered (a new device ID), with a restore copy in the users file, the lock screen offers "Restore this device with Face ID". It asks for a PIN only when the copy needs one. The entry restored is the one of this app (Safari or the Home Screen app: the same place, else the only one with no place). It is never the other app's entry of the same passkey. The entry is bound to the new device key, and the move is published by itself.
6. A PIN set on an entry removes its restore copy without a PIN (the PIN copy replaces it). Entries with a PIN or a code server never get one.
7. Older app versions ignore `restore` and `publish` (unknown fields). The users file stays valid for them.
8. The app shell stays within its 320 KB budget: Match my face's UI (`js/facematch.js`) and the publishing logic (`js/publish.js`) load on first use.
9. Tests: unit tests (publish: classic, share, open, tamper, remove; faceid/vault: the copy, restore by Face ID alone, the entry of this app, refusals, validation) and browser tests (share a made-up classic token, publish with it, the copy added at unlock, the data cleared, restored with Face ID alone and the move published, stop sharing). 100% of lines and functions.

## Tasks
- [x] `js/publish.js`: classic tokens, isClassic, NOT_TOKEN, CLASSIC_NOTE, isShared, shareToken, sharedToken, keepToken, setShared, fixUsers
- [x] `js/vault.js`: `restore` validated, the `restore` change, a PIN drops the copy, `publish` validated
- [x] `js/faceid.js`: restorable (restore or rescue), wantsRestore, entryForHere, restoreHere with Face ID alone
- [x] `js/app.js` and `index.html`: About › Publishing (share switch, Stop sharing), canPublish/publishHere with the shared token, maintainUsers after each Face ID unlock, the lock screen's restore without a PIN, Match my face loaded on demand
- [x] `js/facematch.js` (moved from app.js), `js/offline.js` (it joins the face package)
- [x] The user's classic token shared in the live users file (encrypted, with the passphrase's data key); never written in plain text anywhere
- [x] Tests, docs (user guide, security, decisions, CHANGELOG), version 1.43.0

## Dev Notes
- Security trade-offs, chosen by the user:
  - A shared token can be read by anyone approved who opens the notes. Before, each publisher pasted their own.
  - A classic token reaches every repository of its owner.
  - A restore copy without a PIN lets the synced passkey alone restore the entry on any device of the same iCloud Keychain. The 1.39.1 design needed a PIN for a restore.
  - All three are in `docs/security.md` and in About › Publishing's help.
- `fixUsers` uses `notesKeyFromPrf` (the face check of the app lock), so there is no second Face ID prompt.
- `withRebound` keeps a restore's entry until a published file has it. `maintainUsers` reads it after the restore, so the move is published at the same unlock.
- OWASP: A01 (least privilege advised, a classic token warned); A02 and Mobile M1 (encrypted at rest, never plain, under the notes' key); A04 (No lost update still holds: base blob check before any write); A08 (only ciphertext is committed).
