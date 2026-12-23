# Design

## Context
- Users file (vault v4): `recipients`, `check`, `parts`, `totp?`, `retired?`. Every app version validates only the fields it knows, and `changeVault` spreads the rest. So new fields pass through older versions untouched.
- Passkey entries are bound to a device ID (1.24.0). The ID is a random key in the browser's IndexedDB. A request-approved entry (`epk`) also needs the request key, which is sealed in localStorage.
- WebKit removes both after 7 days of Safari use without a visit to the site. The 1.39.1 restore copy (`rescue`) existed only with a PIN.
- Publishing (1.39.2) uses a token kept per person under their lock key. The app shell is budgeted at 320 KB gzipped as published; 1.42.0 was just under it.

## Goals / Non-Goals

**Goals:**
- One token, classic or fine-grained, usable by every approved device, never in plain text.
- A browser that lost its storage opens again with Face ID alone, moving its own approval to its new device ID and publishing that by itself.
- Nothing breaks for devices still on an older version.

**Non-Goals:**
- Rotating the notes' data key when a device is removed.
- Telling two Apple devices apart that share one synced passkey in the same kind of app (Safari).
- Native app changes: the native app ignores both new fields.

## Decisions
- **Shared token**:
  - `publish: { v, iv, data }` at the top of the users file;
  - AES-256-GCM with additional data "publish";
  - key = HKDF-SHA-256(ikm = notes data key, salt 32 zero bytes, info "Basic Bodice Block GitHub token v1:shared").
  - Only a device that opens the notes can read it.
  - Alternative rejected: wrapping it per recipient. Every recipient already holds the data key, so it would add size and no security.
- **Precedence**: the person's own token first, else the shared one (from the file being published, else the base).
- **Restore copy without a PIN**:
  - `restore: { iv, wrapped }` = `wrapKey(prf, dataKey)`, the passkey's PRF secret alone.
  - Added by the device itself after a Face ID unlock, using the app lock's face check (`notesKeyFromPrf`), so there is no second prompt.
  - Only for entries with no PIN, no code server and no copy. A PIN removes it.
  - A new field rather than a `rescue` without a PIN: older versions require `rescue.pin` and would reject the whole file.
- **Which entry a restore binds**: the passkey's entry with this app's place (Safari or Home Screen app), else the only one with no place. It is never the other app's entry, which the 1.39.1 code could pick. The place is stamped on restore and when a copy is added.
- **Publishing the move**: `withRebound` keeps the restored entry locally until a published file has it. `maintainUsers` reads it at the same unlock and publishes (`fixUsers`). A failure says so only when a move is waiting, and is retried at the next unlock.
- **Size**: Match my face's UI (`js/facematch.js`) and the publishing logic (`js/publish.js`) load on first use. The shell drops from 321.3 KB to 317.5 KB.

## Risks / Trade-offs
- The shared token can be read by every approved person. A removed device that kept the data key could still read it, so revoke the token on removal. Documented; the user's choice.
- A classic token reaches all of the owner's repositories. Accepted with a warning; a fine-grained token is advised.
- A PIN-less entry can be restored by any device holding the synced passkey, which weakens "one approval per device". A PIN keeps the stricter rule. Documented.
- An older version that sets a PIN keeps the `restore` copy until a newer version changes the entry. Low risk: devices update at their next start.
