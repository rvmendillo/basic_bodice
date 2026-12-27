## Context
Story 11.0 (TDR Studio spec v1.1). Decisions: all four phases in slices; a Studio view in this app; encrypted data shared between approved devices; roles on the app's users. Constraints: the constitution (privacy I and VI, tests II, offline and orientation IV, OWASP V), no change to the vault, users-file or lock formats, a public repository.

## Goals / Non-Goals
- Goals:
  - exact costing (the source's tests to the centavo);
  - no lost or duplicated records across devices, offline first;
  - finance data unreadable without finance access;
  - small modules loaded on demand, within the app shell budget.
- Non-goals:
  - BIR-compliant invoicing;
  - a server or database host;
  - Messenger API (needs Meta app review; share sheet instead);
  - any native iOS work (PWA only, the owner's decision).

## Decisions
1. **Money** (`js/studio/money.js`): exact rationals over BigInt, in centavos. Values are kept as fractions until shown, then rounded half up to ₱0.01. Rationale: ₱250 ÷ 36 × 45 must be ₱312.50 exactly, and rule 13 (an old quotation never changes) needs stored exact inputs.
2. **Units** (`units.js`): length (inch, yard, metre, cm), mass (g, kg), count (piece, spool), and a material's custom purchase unit (e.g. 100 g). The conversion factor is exact and rational. Width is a separate attribute and never part of consumption.
3. **Store** (`store.js`):
   - IndexedDB `bodice-studio-data`; one record per entity `{ id, type, scope, v, hlc, fields, archived }`;
   - fields are sealed with AES-GCM under the scope key (`studio` or `finance`); the record id and type are associated data;
   - an append-only audit store.
4. **Events:** stock movements (purchase, withdrawal, remnant, wastage, adjustment) and payments are immutable events with UUIDs. Stock and balances are derived from events, so a replay adds nothing (no duplicate deduction or payment).
5. **Sync** (`sync.js`):
   - the `studio-data` branch, through the GitHub token already used for publishing;
   - each device writes `ops/<deviceId>/<seq>.json`: a sealed batch of changes and events;
   - no file is ever written by two devices, so pushes never conflict;
   - a device reads the others' files after its last seen seq;
   - merge: per-field last writer wins by HLC (ties broken by deviceId); events by set union;
   - each change shows "Saved on this device" until pushed, then "Synced";
   - sync runs on open, on return to the front and on a manual "Sync now", never assumed in the background on iOS.
6. **Keys** (`roles.js`):
   - random `studio` and `finance` AES keys, wrapped for each approved device (as the notes' master key is) in a sealed `studio/keys.json`;
   - finance is wrapped only for devices whose users have finance access;
   - revoking access re-keys finance and re-seals future data. Past ciphertext stays readable to keys already held: documented.
7. **Roles:**
   - owner/admin: all;
   - accounting: Money and Costing read, payments and expenses write;
   - designer: Clients, designs, measurements, quotations without internals;
   - pattern maker: measurements, orders, the drafting stage;
   - seamstress: orders, stages, fittings, QC, withdrawals (quantities only);
   - production assistant: orders, stages, inventory quantities.
   Prices, costs and rates are finance scope.
8. **Accounting** (`ledger.js`):
   - a default chart: 1000 Cash, 1010 Bank, 1020 GCash, 1030 Maya, 1100 AR, 1200 Inventory, 2000 AP, 2100 Customer deposits, 3000 Owner's equity, 4000 Sales, 5000 COGS (materials), 5100 Direct labor, 6000+ expense categories;
   - each event posts a balanced entry, and reports derive from the journal;
   - the notes (Philippine accountant review; not a BIR invoice) are shown in Money.
9. **Quotation PDF:** the app's own `js/pdf.js` (text PDF, no internals), saved as a record version.
10. **Files:** photos are redrawn as JPEG without metadata (as `studioui.asJpeg`), sealed, and stored as chunked records, within a storage meter.
11. **Constitution:** amend with VII "Business records": encrypted, synced only sealed, finance scoped by role, made-up data in tests and demos. Version 1.5.0.

## Risks / Trade-offs
- Client-side roles cannot stop a determined insider who already holds a key; the finance key limits what each device can open.
- The public repository holds only ciphertext and its metadata (sizes, times, device ids); documented in `docs/security.md`.
- iOS storage can be evicted: Persist is requested, and backups are encouraged.

## Migration Plan
None: new data. Drafting profiles are untouched, and a client links to a profile by id.

## Open Questions
- The accountant's review of the chart of accounts (the app notes it).
- Messenger API (later).
