# Proposal

## Why
Story 11.4. The owner asked to "allow delete option in everything in studio but keep a permanent audit trail of all actions". Today nothing can be deleted, and the log each device keeps says only that something changed, not what; no page shows it, and it never leaves the device.

## What Changes
- **Delete** for every kind of record, for whoever may change it. It leaves lists, totals, stock, books and exports at once. What belongs to it is named first. Undo, and later **Bring it back** from the log.
- **Void** for money, stock and journal records, as in QuickBooks: it stays in the list at ₱0.00 with a reason. This is today's Cancel.
- **The audit log:** who, role, device, when, which record, every field before and after, and why. Written together with the change. Also documents sent, exports, backups, roles, devices, and the Studio opened.
- The log is sealed by scope, chained entry by entry, kept in full by every device, and put right on GitHub when something is missing or changed there.
- A page for the owner and accounting, with filters and a search.
- **BREAKING (a rule):** constitution VII said "archive, not delete". It becomes: deleting is allowed, and the log keeps every action; nobody can change or delete an entry in the app.

Constitution: VII (amended to 1.7.0; records and log sealed, money exact, made-up data), V (fails closed: a change that cannot be logged is not made), II (tests), IV (phone, offline).

## Capabilities

### New Capabilities
- `studio-audit-log`: what is logged, how it is kept and repaired, and the page that shows it.

### Modified Capabilities
- `studio-data`: Delete; the log in place of "no silent loss by archiving"; the log in backups and exports.
- `studio-accounting`: Void and Delete of money records.
- `studio-inventory`: a stock move deleted or voided.
- `studio-screens`: how deleting asks, and what it offers.

## Impact
- `js/studio/store.js` (one transaction for a record and its entry), new `js/studio/seal.js`, `audit.js` (entries and the chain), `words.js` (records and fields in words), `logsync.js` (files under `audit/`), `belongs.js` (what goes with a record), `delete-ui.js` and `audit-ui.js` (the pages), `records.js`, `kit.js`, every screen module, `sync.js`, `session.js`, `backup.js`, `export.js`.
- No change to the format of a record or of the change files. Devices on 1.55 and before leave a deleted record out, as they do with an archived one, and do not read `audit/`.
- The browser's database keeps its version: entries use the store that is there.
