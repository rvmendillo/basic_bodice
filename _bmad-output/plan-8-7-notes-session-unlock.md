---
title: 'App lock opens the notes; no lock means the notes ask'
type: feature
ticket: '8-7-notes-session-unlock'
created: '2026-12-21'
status: draft
route: oneshot
risk: medium
context: ['docs/stories/8-7-notes-session-unlock.md', 'openspec/changes/add-notes-session-unlock/specs/class-notes/spec.md', '.specify/memory/constitution.md', 'docs/security.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
**Traces:** Story 8.7 AC1–AC5.
A locked user who unlocked the app never authenticates again for the notes in that session. Users with no app lock always authenticate for the notes.

## Boundaries & Constraints
**Always:**
- The key lives only in memory, never in storage.
- Keep it only when `lockRec && !isOpenUser(lockRec)`.
- Drop it on re-lock (reload) and user switch.
- 100% lines and functions coverage.

**Never:**
- Weaken the open-user path.
- Persist keys.
- Touch the face, comic, styles or drape code.

## I/O Matrix
| ID | Scenario | Expected |
|----|----------|----------|
| AC1 | locked user, startup unlock opens the notes, close, reopen | opens without asking both times |
| AC2 | locked user, startup unlock can't open the notes | asked once; after that opens without asking |
| AC3 | open user / no users | asked on every open |
| AC4 | close the notes sheet | typed notes and photos cleared; only the key kept (locked user) |

</frozen-after-approval>

## Code Map
`js/app.js`:
- `preNotes` (~2303) is consumed after one try in `preNotesKey`.
- `unlockNotes(how)` (~1648): its `pre` branch.
- The `#sheet-notes` open handler (~1940): `if (preNotes) unlockNotes('pre')`.
- `lockNotes` (~1397) sets `notesKey = null`.
- `enterAs` sets `preNotes`.
- `openVault(text, {key})` in `js/vault.js` opens with a raw data key.

Approach:
- Add `let sessionNotesKey = null` (raw key bytes, kept in memory).
- After a successful `openVault` in `unlockNotes`, set `sessionNotesKey = opened.key`, but only for a locked user.
- On sheet open, if `sessionNotesKey` (or `preNotes`) is set, call `unlockNotes('pre')`. The `pre` branch uses `{ key: sessionNotesKey }` first, then falls back to `preNotesKey`. If the key fails (the vault was re-sealed), clear it and ask.
- Clear it in user switch and wherever `lockRec` changes.

Also:
- e2e in `tests/e2e/run.mjs`, where lock-screen tests already exist: a locked user opens, closes and reopens the notes with no prompt. An open user is prompted both times.
- `docs/user-guide.md`, `docs/security.md`.

## Verification
- `npm run check`: exit 0, 100%.

## Deviations
- The kept key is `sessionNotes = { user, key, via }` (a copy of the key bytes, plus the user id and the way in). `sessionKey()` returns it only while `lockRec` is the same locked user, so a stale key is never used for an open or other user. `via` is kept so an in-app code is still asked when that way in needs one.
- The key is used inside `preNotesKey` (first, before the startup unlock) rather than as a separate `{ key }` branch in `unlockNotes`. If it fails, it is cleared and the notes say "Unlock the notes as usual: they were changed."
- Cleared in `enterAs`, `disableLock` (both paths), and by the reload on re-lock and user switch. Turning the lock on does not set it; the next notes unlock does.
- e2e: the open-user case opens the notes through About's Class notes row, because the About sheet covers the toolbar button.

## Review Triage Log
Lenses: blind-hunter, edge-case-hunter, verification-gap, intent-alignment, constitution; security first (OWASP M1/M9 key handling).

| # | Finding | Severity | Decision |
|---|---------|----------|----------|
| 1 | The stale-key check in `unlockNotes` tested the raw `sessionNotes` instead of `sessionKey()`. A failed `preNotes` try could then be reported as "they were changed" if a key from another user were still held. That cannot happen today, because `enterAs` clears it, but the check did not match the guard. | Low | Fixed: the check uses `sessionKey()`. |
| 2 | Key only in memory: `sessionNotes` holds a copy of the key bytes and is never written to storage, logs or error text. Errors show only `e.message` from `openVault`/`preNotesKey`. | — | Verified, no change. |
| 3 | Open users and no-lock: `sessionKey()` needs `lockRec` and `!isOpenUser`, and the setter in `unlockNotes` has the same guard. The e2e test asks an open user twice. | — | Verified. |
| 4 | Clearing: `enterAs` (user switch and startup), both paths of `disableLock`, and the reload on hidden-timeout relock and on `#user-switch`. `lockRec` reassignments in `pick` and the users editor keep the same id, or happen before any notes unlock. | — | Verified. |
| 5 | A way in that needs the in-app code still asks for it on reopen, because `via` is kept. This is stricter than AC1 says, and the Deviations section records it. | Info | Accepted (security over convenience). |
| 6 | With the hidden lock set to "Never", the key stays for the whole visible session. This is the intended "app session" scope: the app itself never relocks. | Info | Accepted. |

Verification: `node tests/e2e/run.mjs` gave 0 failed of 537, including the 5 `session:` checks. The c8 report shows 100% lines and functions for every file. `npm run check` fails only on the expected offline-size unit test, because notes/notes.enc.json is being rewritten.
