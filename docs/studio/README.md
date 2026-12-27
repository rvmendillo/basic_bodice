# TDR Studio — owner's guide and handover (work in progress)

TDR Studio is the atelier's management and accounting system, inside the Basic Bodice Block app (the PWA). Choose **Studio** in the layout switch, beside Dressmaker and Designer.

## Available now
- **Today:** counts of clients, quotations, projects, low materials, purchases, and outstanding balances.
- **Clients:** clients with dated measurement sets (inches or centimetres, custom fields). A new set never overwrites an earlier one.
- **Costing:**
  - materials, each with its first purchase as its own batch;
  - the garment costing: material lines, labor lines, other costs, overhead and profit;
  - cost-plus, 2.5× labor and 3× labor side by side;
  - "Quote at …" saves the quotation and makes the client's PDF, which has no internal costs or rates.
- **Orders:** an approved quotation becomes an order with a production stage.
- **Money:**
  - payments and expenses;
  - receivables;
  - the income statement, balance sheet and cash flow from a double-entry journal.
- **Roles:** the first person to open the Studio on a device is the owner. Other roles see fewer tabs, and roles without finance access are not given the finance key on that device.

## Not built yet (planned, story 11.0)
- **Sync between devices:** the engine (`js/studio/sync.js`) is tested, but not yet connected to the screens. Today each device keeps its own Studio data.
- **Backup and export of the Studio data:** not yet included in the app's backups, and there is no export yet.
- **Not yet on the screens:**
  - designs, suppliers, more purchases of a material, withdrawals, remnants, fittings, QC, actual costing;
  - the other reports;
  - Phase 4.
- **Role assignment by the owner** in the app.

## Important notes
- Have a qualified Philippine accountant review the accounting before relying on it for tax or regulatory reporting.
- A quotation, payment record or receipt here is not a BIR-compliant sales invoice.

## For a developer
- **Code:** `js/studio/` (money, units, costing, inventory, store, roles, sync, ledger, quote, ui).
- **Tests:** `tests/studio-*.test.mjs`, with the specification's acceptance tests 1–7, and the Studio steps in `tests/e2e/run.mjs`.
- **Data:**
  - IndexedDB `bodice-studio-data`, with stores `records` (sealed fields, AES-GCM) and `audit` (who, when, what);
  - keys in `bodice-studio-keys`.
- **Specs:** `docs/stories/11-0-tdr-studio.md`, `openspec/changes/add-tdr-studio/`, constitution VII.
