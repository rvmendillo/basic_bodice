# TDR Studio: owner's guide and handover

TDR Studio is the atelier's management and accounting system, inside the Basic Bodice Block app. Choose **Studio** in the switch, beside Dressmaker and Designer.

| Document | For |
|---|---|
| [Using the Studio](guide.md) | everyone: what each tab does, step by step |
| [Backup and restore](backup.md) | the owner |
| [Set-up, hosting, services and costs](setup.md) | the owner |
| [The data](data.md) | a developer, or whoever takes the data elsewhere |
| [Several devices, roles, a lost phone](../user-guide.md#the-studio-on-several-devices) | the owner |
| [Decisions](../decisions.md) | why it is built this way |

Two samples of the client's document: [without](sample-quotation.pdf) and [with a photo](sample-quotation-with-photo.pdf).

## Roles
| Role | Tabs | Sees money |
|---|---|---|
| Owner | Dashboard, Sales, Expenses, Reports, Atelier, and Settings in full | yes |
| Accounting | Dashboard, Sales, Expenses, Reports, Atelier. Customers with their contact, measurements and fittings; no designs | yes |
| Designer, Pattern maker | Today, Clients, Orders | no |
| Seamstress, Assistant | Today, Orders | no |

- Give each device its role when you approve it, or later, on the **Approved devices** page. It also shows each device's safety code: compare it with the one in that device's Studio › Settings before you let one in that asks.
- Your devices and your people's are one **organization**, with an ID. There can be several, each on its own: [user guide](../user-guide.md#the-studio-on-several-devices).
- On a shared phone, **Settings › People on this phone** gives each person their own role. Someone without one sees what a seamstress sees.
- A device without a money role never receives the key to the money records.

## Not built yet
- Replying to Messenger from the app. It needs Meta's approval and a server. Sharing works through the share sheet.

## Important notes
- Have a qualified Philippine accountant review the accounting before relying on it for tax or regulatory reporting.
- A quotation, payment record or receipt here is not a BIR-compliant sales invoice.

## For a developer
- **Code:** `js/studio/`, one module per concern.
  - Rules, without a screen: `money`, `units`, `costing`, `inventory`, `quote`, `versions`, `ledger`, `books`, `reports`, `sheets` (each report line by line), `reconcile`, `closing`, `recurring`, `statement`, `paper` (what the documents for a client have in common), `settings`, `records` (one reading of everything), `belongs` (what goes with a record), `fittings`, `drafting` and `drafted` (the Dressmaker's measurements and drafts), `words` (records in words, for the log), `export`, `message`, `measures`, `roles`, `terms` (customer or client), `find`, `nav`.
  - Storage and sync: `store` and `seal`, `audit` and `logsync` (the log), `sync`, `link` and `word` (the signed list of devices), `org` (an organization's ID and branch), `rooms` (several on one device), `self` (this device's key pair), `session`, `joining` (what a device brings along, and the same client in both lists), `whose` (whose client it is), `backup`, `whole` (the Studio in a person's own copy), `people` (one list of clients with the Dressmaker; what of a draft is shared: `js/drafts.js`).
  - Screens: `ui` (tabs, pages, drawing), `kit` (forms, lists, rows), `table` (lists with filters, sorting and totals), `chart`, `period`, and one per part: `dashboard-ui`, `sales-ui`, `expenses-ui`, `reports-ui`, `atelier-ui`, `today-ui`, `clients-ui`, `designs-ui`, `costing-ui`, `stock-ui`, `orders-ui`, `quotes-ui`, `statement-ui`, `money-ui`, `books-ui`, `reconcile-ui`, `closing-ui`, `recurring-ui`, `growth-ui`, `settings-ui`, `org-ui`, `devices-ui`, `find-ui`, `delete-ui`, `audit-ui`, `draft-ui`.
- **A new page:** add it to a module's pages, to the roles in `find.js` and to `scripts/ui-audit.mjs`. The tests fail until all three know it.
- **Money** is exact: fractions over BigInt (`money.js`). Costs keep their fractions until they are shown. What is agreed with a client, paid, billed or booked is whole centavos, so paying the amount shown settles it.
- **Key pairs** are kept through `js/keybox.js`: Safari loses an X25519 key that is kept as it is.
- **Tests:** `tests/studio-*.test.mjs`, with the specification's acceptance tests 1 to 7; `tests/e2e/studio.mjs` with one, two and three phones; `tests/e2e/studio-books.mjs`, the layout of the owner and accounting on a phone and an iPad; `tests/e2e/keys.mjs` (the app closed and opened again); `npm run audit:ui` (every page, on an iPhone and an iPad). What needs no Face ID also runs in Safari's engine. All clients and amounts are made up (`scripts/studio-demo.mjs`).
- **Specs:** `docs/stories/11-0-tdr-studio.md` (checked line by line in `_bmad-output/story-11-0-check-1-55.md`), stories 11.1 to 11.8, `openspec/specs/studio-*`, constitution VII. What is protected and what is not: [security](../security.md#the-studio-on-several-devices-1540).
