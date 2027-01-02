# The Studio's data

Structured records, each sealed on its own. There is no server and no database service: the records are in the browser's database on each device, and travel as sealed changes.

## A record
| Part | Meaning |
|---|---|
| `id` | Its own, for ever: a random one, or for some a fixed one (a setting, the price of an order), so that two devices make the same record |
| `type` | One of the 28 below |
| `scope` | `studio`, or `finance` for records with money. Each scope has its own key; a role without money never has the second |
| `v` | How many times it was written here |
| `hlc` | When it was last changed, by a clock that agrees between devices |
| `created`, `updated` | Times |
| `archived` | Put away. With a field `voided` in the body it no longer counts; with `deleted` it is in no list, total or export. Nothing is erased: it can be brought back |
| `wait` | Not sent yet: which changes, or all of it |
| `local` | On this device only: a client whose person keeps them to themselves, with their measurements. Never sent. `match`: until the organization has the same client |
| `body` | The fields, sealed with AES-256-GCM under the scope's key and tied to this record. Inside, each field has its own clock: when two people change one record, each field keeps the later change |

Amounts and quantities are exact: a fraction as text (`"71/2"`), never a floating-point number. What is agreed, paid, billed or booked is whole centavos. Dates are `YYYY-MM-DD`.

## The records
**Scope `studio`** (every role gets these):
| Type | Holds | Belongs to |
|---|---|---|
| `client` | name, phone, email, address, preferences, colours, important dates, notes, the next fitting that no order arranges; `whose`: the names of the people it belongs to | |
| `measurement` | date, unit, the values by name: the Studio's, the drafting's (`neckline`), those a style adds (`draft:cuff`), your own (`custom:…`); `null` for one that was taken out that day | client, order |
| `design` | name, category, the words of §1D, a small picture | client (or no one) |
| `supplier` | name, contact, address, what they supply, rating, notes | |
| `material` | name, category, colour, description, the unit it is bought in and used in, width, length of a piece, reorder level, notes | supplier |
| `order` | number, garment, stage, dates, who makes it, construction notes, references. Its price is not here: it is in a `costing` | client, quotation, design, measurement |
| `fitting` | date, what was seen, what to change, the next appointment | order |
| `qc` | the nine checks, notes, passed or not | order |
| `file` | one photo or sketch, redrawn without its metadata | the record that names it |
| `campaign`, `post`, `inquiry` | the marketing plan, each post, who asked | campaign, client |
| `draft` | the client's draft in the Dressmaker and the Designer: garment, style, darts, curves, size for sale, `steps` done, notes, materials, the 3D person's body and fabric. Nothing of a face (`js/drafts.js`). One for each client, `draft-<client>` | client |
| `config`, `stage` | the production stages; the organization's name (`config-org`) | |

**Scope `finance`** (roles that see money):
| Type | Holds | Belongs to |
|---|---|---|
| `stock` | every move: bought, used, left over, wasted, counted; with amount, price, day | material, batch, order |
| `batch` | what is noted beside the moves: lot, place, usability, its receipts | material |
| `document` | a receipt: a photo or a PDF | batch |
| `costing` | a costing kept (`sheet`), hours worked (`labor`), the agreed price of an order (`order`) | client, order |
| `rate` | what an hour of each activity costs | |
| `setting` | how prices are worked out, your own payment methods, a material's own markup; the closing of the books: up to which day, since when, and what each account came to | |
| `quotation`, `version` | a quotation and each of its versions, with the calculation it came from | client |
| `payment` | amount, day, method, reference | order |
| `expense` | category, amount, day, method, payee; the plan and the day it was made from | order, if it was for one; supplier; plan |
| `payable` | a supplier's bill, or a payment of one | supplier, purchase |
| `journal` | entries of your own | |
| `recurring` | an expense that comes back: what for, how much, how often, from which day, the days left out | |
| `reconcile` | an account's statement: its last day and balance, and the entries on it, each as it was then | |

What is worked out is not stored: stock on hand, what is owed, the journal, the statements and the reports come from these records each time (`records.js`, `books.js`, `ledger.js`, `reports.js`, `sheets.js`).

## Corrections
A money record is never changed in place. Changing its amount, day or order makes a new record that `replaces` it, and the old one gets `voided` with the day and the reason. The journal takes the old one back on the day of the correction. When the new one is dated in a month that is over by then, it goes in on that day too: a month that is over stays as it was. Deleting is the exception: the record leaves the journal as if it had never been there, and the log says so.

**Closed books.** Before anything is written the store works out the journal up to the closed day with the change in it, and compares. When it would differ, nothing is written, unless the owner gives a reason. A correction of a record from the closed time gets `booked`, the day it goes into the books.

## The audit log
One entry for each action, written in the same transaction as the change. Every device has its own chain: its entries are numbered without a gap, and each carries the SHA-256 fingerprint of the one before. Kept as `{ d, n, s, p, iv, ct }`: device, number, scope, fingerprint, and the sealed entry (person, role, device name, time, action, record, each field before and after, reason). A role without money keeps the entries about money, and cannot open them.

## On the device
Each organization has a room of its own on a device (`rooms.js`): these three databases and the roles of the people there. The first one's have these names; those of a further one end with its ID. `localStorage` `bodice-studio-rooms` says which there are, and which is open for whom.

| IndexedDB | Holds |
|---|---|
| `bodice-studio-data` | the sealed records, and the sealed audit log |
| `bodice-studio-keys` | the keys of the two scopes, in use and earlier |
| `bodice-studio-sync` | this device's own key pair (the same in every organization), its organization and its place there, what it has sent and read, which client is which profile |

## On GitHub (only in an organization)
The first organization's branch is `studio-data`, a further one's `org-<its ID>`:
| File | Holds |
|---|---|
| `keys.json` | the organization's ID, the devices and their roles, and the devices whose key was compared when they were approved (`known`), signed by the owner; and the keys sealed for each device |
| `ops/<device>/<number>.json` | the sealed changes of one device, in order. After 60 files they are made into one |
| `audit/<device>/<first>-<last>.json` | the sealed log entries of one device. After 40 files they are made into one |

Nothing in it can be read without a key: no name, no amount, no title. What can be seen: the organization's ID, how many devices there are, their roles, when they write and how much. A person's own backups are on branches of their own, `copy-…`: [user guide](../user-guide.md#backup-on-github). More in [security](../security.md#the-studio-on-several-devices-1540).
