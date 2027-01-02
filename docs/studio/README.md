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
| Owner | all, and Settings in full | yes |
| Accounting | Today, Costing, Orders, Money | yes |
| Designer, Pattern maker | Today, Clients, Orders | no |
| Seamstress, Assistant | Today, Orders | no |

- Give each device its role on the **Approved devices** page. It also shows each device's safety code: compare it with the one in that device's Studio › Settings before you let it in.
- On a shared phone, **Settings › People on this phone** gives each person their own role. Someone without one sees what a seamstress sees.
- A device without a money role never receives the key to the money records.

## Not built yet
- Delete and Void for every record, with a log of who did what that one can read (planned: 1.56.0). Today things are archived or cancelled, and can be brought back.
- All the drafting measurements in the Studio; today bust, waist and hip are shared (planned: 1.56.0).
- A copy of everything that goes to GitHub by itself, encrypted, also for a phone that shares with no one (planned: 1.56.0). Today: save a backup.
- The layout for someone used to QuickBooks, with Reconcile, Close the books, a statement for the client and recurring expenses (planned: 1.57.0).
- An organization ID to choose which devices work together (planned: 1.58.0).
- Replying to Messenger from the app. It needs Meta's approval and a server. Sharing works through the share sheet.

## Important notes
- Have a qualified Philippine accountant review the accounting before relying on it for tax or regulatory reporting.
- A quotation, payment record or receipt here is not a BIR-compliant sales invoice.

## For a developer
- **Code:** `js/studio/`, one module per concern.
  - Rules, without a screen: `money`, `units`, `costing`, `inventory`, `quote`, `versions`, `ledger`, `books`, `reports`, `settings`, `records` (one reading of everything), `export`, `message`, `measures`, `roles`, `find`, `nav`.
  - Storage and sync: `store`, `sync`, `link` and `word` (the signed list of devices), `session`, `backup`, `people` (one list of clients with the Dressmaker).
  - Screens: `ui` (tabs, pages, drawing), `kit` (forms, lists, rows), and one per part: `today-ui`, `clients-ui`, `designs-ui`, `costing-ui`, `stock-ui`, `orders-ui`, `quotes-ui`, `money-ui`, `books-ui`, `growth-ui`, `settings-ui`, `devices-ui`, `find-ui`.
- **A new page:** add it to a module's pages, to the roles in `find.js` and to `scripts/ui-audit.mjs`. The tests fail until all three know it.
- **Money** is exact: fractions over BigInt (`money.js`). Costs keep their fractions until they are shown. What is agreed with a client, paid, billed or booked is whole centavos, so paying the amount shown settles it.
- **Key pairs** are kept through `js/keybox.js`: Safari loses an X25519 key that is kept as it is.
- **Tests:** `tests/studio-*.test.mjs`, with the specification's acceptance tests 1 to 7; `tests/e2e/studio.mjs` with one, two and three phones; `tests/e2e/keys.mjs` (the app closed and opened again); `npm run audit:ui` (every page, on an iPhone and an iPad). What needs no Face ID also runs in Safari's engine. All clients and amounts are made up (`scripts/studio-demo.mjs`).
- **Specs:** `docs/stories/11-0-tdr-studio.md` (checked line by line in `_bmad-output/story-11-0-check-1-55.md`), stories 11.1 to 11.3, `openspec/specs/studio-*`, constitution VII. What is protected and what is not: [security](../security.md#the-studio-on-several-devices-1540).
