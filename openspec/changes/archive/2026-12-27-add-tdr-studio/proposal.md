## Why
TDR Atelier's owner sent the TDR Studio handover specification (v1.1, story 11.0). She wants the atelier run from this app: clients and measurements through costing, quotations, production, payments and accounting. Her staff should see only what their roles allow. It must work on iPad, iPhone and desktop, offline. The decisions taken: all four phases, in slices; a Studio view in this app; encrypted data shared between approved devices; roles on the app's own users.

## What Changes
- A **Studio** layout and tab set beside Dressmaker and Designer. Clients and measurements are shared with drafting.
- An encrypted, structured **record store**. Each entity is its own record, versioned, with an append-only audit log, and works offline.
- **Sync** between approved devices through the repository's `studio-data` branch:
  - each device writes only its own sealed change files, so pushes never conflict;
  - records merge per field; money and stock are idempotent events, so nothing is ever counted twice.
- **Roles and permissions** on the app's existing users. The `finance` data (costs, rates, prices, payments, accounting) is encrypted with its own key, given only to owner and accounting devices.
- **Phase 1:**
  - dashboard, clients, dated measurement history (in and cm), design library, materials (separate purchase and consumption units), suppliers;
  - inventory in purchase batches with remnants and wastage;
  - labor activities and rates;
  - the costing calculator with three pricing methods side by side;
  - a quotation PDF that never shows internal costs, with revisions.
- **Phase 2:** orders from approved quotations; customisable production stages linked to the drafting; material withdrawal deducted once; fittings; the QC checklist; estimated against actual costing.
- **Phase 3:**
  - payments (cash, bank, GCash, Maya, custom);
  - receivables, payables and expenses;
  - double-entry accounting (chart of accounts, journal, ledger);
  - the nine reports;
  - the Philippine-accountant and BIR notes shown in the app.
- **Phase 4:** analytics, supplier comparison, CRM, marketing, and Messenger messages through the share sheet (API later).
- Backup and restore, export (JSON and CSV), protection against deletion (archive and undo), and documentation in `docs/studio/`.

## Capabilities
### New Capabilities
- `studio-data`: the encrypted record store, audit log, sync, conflicts, backup, restore and export.
- `studio-roles`: roles, permissions and finance-key scoping on the app's users.
- `studio-atelier`: dashboard, clients, measurements, designs, suppliers.
- `studio-inventory`: materials, units and conversion, purchase batches, remnants, wastage, valuation.
- `studio-costing`: labor rates, the costing calculator, the three pricing methods, overrides.
- `studio-quotations`: quotations, the PDF, revisions, terms.
- `studio-production`: orders, stages, withdrawals, fittings, QC, actual costing.
- `studio-accounting`: payments, AR/AP, expenses, double entry, reports.
- `studio-growth`: analytics, supplier comparison, CRM, marketing, messaging.
### Modified Capabilities
- `layout`: a third layout, Studio, and its tabs.
- `device-lock-and-users`: users carry a role; the owner assigns roles.
- `backup`: the Studio data is in backups.

## Impact
- New `js/studio/*` modules, loaded on demand: `store.js`, `money.js`, `units.js`, `costing.js`, `inventory.js`, `quote.js`, `ledger.js`, `sync.js`, `roles.js`, and views.
- `index.html`, `css/styles.css`, `js/app.js` (layout, tabs); `sw.js` and `js/offline.js` (offline packages).
- Constitution amendment VII (business records).
- PWA only: no native iOS work (the owner's decision).
- No change to the vault, users-file or lock formats: the Studio keys ride in their own sealed file.
