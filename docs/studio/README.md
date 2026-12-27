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

## Added in 1.50
- **Quotations (Appendix A):** made from the costing in the owner's sample layout (TDR Atelier, TDR-YYYY-NNN). Edit before sending: garment details, priced services, inclusions, terms, payment shares, validity, and a design photo or sketch. A sent quotation changes only as a new version. Each version keeps its status (draft, sent, approved, declined). Print, Email, or Share (Messenger through the share sheet). An approved one becomes the production order. The client never sees costs, hours, rates or profit.
- **Sync between devices** (Today › Sync now, through the app's GitHub token, on the `studio-data` branch):
  - each change is sealed with its scope's key;
  - a new device asks to join; the owner lets it in with a role, changes roles, or takes a device out;
  - a role without money access never receives the finance key.
- **Backup:** the records stay sealed, and the keys are wrapped under a passphrase the owner keeps. Restore keeps newer records.
- **Stock moves** (Costing): buy more, use for an order (oldest batch first, or a named batch), remnants back, wastage or damage, and counted corrections with a note. Each move is an event; impossible moves are refused. There is also a suppliers list with ratings and notes.
- **Orders › Details:** fittings, a QC checklist (passing moves the order to Ready for release), and delivery. With money access: labor logged, and the actual cost against the price and the estimate.
- **Clients:** designs with a photo or sketch, preferred colours and important dates, and the order history.
- **Money › Reports and growth:**
  - by month; best sellers; most-used materials; production and repeat clients;
  - suppliers side by side;
  - CSV exports for the accountant (journal, orders and payments, expenses);
  - campaigns and inquiries (a won inquiry becomes a client).

## Not built yet
- Replying to Messenger from the app (Phase 4E; sharing works now through the share sheet).
- Re-keying the finance scope after a device is taken out (it gets nothing new from the branch it can no longer open only once the keys change; today a removed device keeps the keys it had).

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
