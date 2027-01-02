# Design

## Context
`store.js` `put()` is the one place where a record is written. It logs after the write, in a second transaction, without the contents. Records sync field by field through sealed files of each device (`ops/<device>/…`).

## Goals / Non-Goals
**Goals:** nothing disappears without a trace; the trace cannot be edited in the app, and damage on GitHub shows and is repaired; older versions keep working beside this one.
**Non-Goals:** proof against someone who holds the token and a member's keys and rewrites their own log before anyone has read it (written down in `docs/security.md`); erasing for good what was deleted (the sealed record stays, so that it can be brought back).

## Decisions
- **A deleted record** is `archived: true` with a field `deleted: { at, by, name, role, where, group, why, was }`; what goes together has one `group`, and `was` says whether it was archived before. Older versions leave archived records out of lists and, for money, treat them as cancelled. `readAll` gives deleted ones to nobody: `all`, `live` and `get` leave them out, so no screen, total or export has to know. Rejected: a tombstone without the contents, because it could not be brought back.
- **What belongs to a record** is decided in one pure module (`belongs.js`): for each type, what goes with it, what may stay, and what stands in the way. Deleting an order takes its payments, hours, fittings and stock moves along; who wants to keep the money in the books voids the order instead. Deleting a client asks: the client alone, or everything of theirs.
- **Void** is the field `voided { at, why }` of today, with the entry on the day of voiding. Cancelling an order stays apart: it is what happens when a client really cancels.
- **An entry** is kept as `{ d, n, s, p, iv, ct }` (device, number, scope, fingerprint of the one before, and the sealed body, which is tied to the first three). `p` is the SHA-256 of the entry before it on that device, over its sealed text, so that a device without the finance key can check the chain too. Every device keeps all entries, also those it cannot open.
- **One transaction:** the record's version and the entry's number are checked, and both are written or neither. Two tabs that write at once: one of them tries again.
- **Files:** each sync adds `audit/<device>/<first>-<last>.json` with the new entries. After 40 small files a device makes its own into one. A device reads a file only when it holds numbers it has not seen, and compares what it has with what is there when the folder changed. Entries that are missing or changed there are put back: a device's own by that device, another's by a device whose role has the money key, which can read all of them. The same file is put right three times at most, so that two devices that disagree do not write for ever; the page says so. Rejected: one file per entry (thousands of files), one growing file per device (uploaded whole at every sync).
- **Own entries from before joining** are sealed with the device's own key: before the first upload the chain is written anew under the Studio's key. Nobody had seen it.
- **The old log** (1.49 to 1.55) is taken over once, as entries marked "before 1.56.0", without before and after.
- **The page** opens entries newest first, in portions, until there are enough to show: thousands of entries cost nothing until one searches.

## Risks / Trade-offs
- The log grows: about 600 bytes an entry. 50 entries a day are 11 MB in a year, downloaded once by a new device. Long texts are cut at 300 characters in an entry (the record itself has them).
- A device on 1.55 writes no entries. Its changes show in the log of the device that receives them as "changed on a device with an older version".

## Migration Plan
Ships with 1.56.0. On the first start each device takes over its old log. No record is rewritten. Going back to 1.55 would lose nothing but the page.
