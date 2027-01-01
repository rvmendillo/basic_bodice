# TDR Studio: owner's guide and handover

TDR Studio is the atelier's management and accounting system, inside the Basic Bodice Block app (the PWA). Choose **Studio** in the layout switch, beside Dressmaker and Designer. Step-by-step help is in the [user guide](../user-guide.md#the-studio-on-several-devices).

## What it does
- **Today:** counts of clients, quotations, projects, low materials, purchases and outstanding balances; sync between devices; people on this phone; backup.
- **Clients:** the same people as the Dressmaker's clients.
  - Dated measurement sets (inches or centimetres, custom fields). A new set never overwrites an earlier one.
  - Designs with a photo or sketch, preferences, important dates, and the order history.
- **Costing:**
  - materials, each purchase its own batch; stock moves (use, remnants, wastage, counted corrections); suppliers with ratings;
  - the garment costing: material and labor lines, other costs, overhead and profit;
  - cost-plus, 2.5 × labor and 3 × labor side by side.
- **Quotations** in the owner's sample layout (Appendix A, TDR-YYYY-NNN). The client sees the final price and what is included, never costs, hours, rates or profit. A sent quotation changes only as a new version. Print, Email or Share. An approved one becomes the production order.
- **Orders:** production stages, fittings with photos, a quality checklist, delivery, labor, and the actual cost against the price and the estimate.
- **Money:** payments (**Receive payment** where money is owed, here and on the order) and expenses, receivables and payables, the income statement, balance sheet and cash flow from a double-entry journal, reports, CSV files for the accountant, campaigns and inquiries.

## Roles
| Role | Tabs | Sees money |
|---|---|---|
| Owner | all | yes |
| Accounting | Today, Costing, Orders, Money | yes |
| Designer, Patternmaker | Today, Clients, Orders | no |
| Seamstress, Assistant | Today, Orders | no |

- Give each device its role on the **Approved devices** page. It also shows each device's safety code: compare it with the one in that device's Studio › Today before you let it in.
- On a shared phone, **People on this phone** gives each person their own role. Someone without one sees what a seamstress sees.
- A device without a money role never receives the key to the money records.

## Several devices
- Every change is encrypted on the device before it goes to GitHub (the `studio-data` branch).
- The owner signs the list of devices. Taking a device out, or its money role, renews the keys.
- After a lost phone: take it out, then change the GitHub token too (user guide, "Backup, and a lost phone").
- **Backup:** save a new file after updating to 1.54.1. Older files bring the records back. Only a file saved on the owner's device, while it was the owner's, can make a new phone the owner again; on an iPhone that needs 1.54.1.

## Not built yet
- All tables as CSV and everything as one JSON file.
- The automatic Face ID backups do not include the Studio yet: use Today › Backup.
- Editing a material, a supplier or a past payment; own labor activities, rates and payment methods.
- The journal, ledger and chart of accounts on screen; planning social posts.
- A tour and Help for the Studio.
- Replying to Messenger from the app (sharing works through the share sheet).

## Important notes
- Have a qualified Philippine accountant review the accounting before relying on it for tax or regulatory reporting.
- A quotation, payment record or receipt here is not a BIR-compliant sales invoice.

## For a developer
- **Code:** `js/studio/`. The rules are in `money`, `units`, `costing`, `inventory`, `quote`, `ledger`, `reports` and `roles`; storage in `store` and `sync`; the keys and the signed list in `link` and `word`; `backup`; and the screens in `ui`, `more-ui`, `quotes-ui`, `devices-ui`, `people` and `kit`.
- **Money** is exact: rational numbers over BigInt (`money.js`). Costs keep their fractions until they are shown. What is agreed with a client, paid, billed or posted to the books is whole centavos, so paying the amount shown settles it.
- **Data on the device:** IndexedDB `bodice-studio-data` (sealed records and the audit list), `bodice-studio-keys` (the Studio's keys here), `bodice-studio-sync` (this device's own key pair, its place in the Studio, and what it has read and sent). Key pairs are kept through `js/keybox.js`: Safari loses an X25519 key that is kept as it is.
- **Tests:** `tests/studio-*.test.mjs`, with the specification's acceptance tests 1 to 7, `tests/e2e/studio.mjs` with two and three phones, and `tests/e2e/keys.mjs` (the app closed and opened again). The first and the last also run in Safari's engine. All clients and amounts are made up.
- **Specs:** `docs/stories/11-0-tdr-studio.md`, `docs/stories/11-1-studio-on-several-devices.md`, `docs/stories/11-3-studio-works-on-the-iphone.md`, `openspec/specs/studio-*`, constitution VII. What is protected and what is not: [security](../security.md#the-studio-on-several-devices-1540).
