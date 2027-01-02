# Story 11.0, line by line against the app (1.55.0, 1 January 2027)

Each line of the owner's specification, where it is in the app, and the test that shows it. "unit" is `tests/studio-*.test.mjs`, "browser" is `tests/e2e/studio.mjs`. Three lines are not built yet: they are at the end.

## General
| Line | In the app | Shown by |
|---|---|---|
| G1 devices | The Studio layout, pages on an iPhone, list and page side by side on an iPad | `npm run audit:ui` (every page, both devices, both ways up), browser "studio wide" |
| G2 offline | Records on the device; the line under the tab says what is saved here only and when it was synced; photos are made small and kept apart from the lists | browser "offline, the change is kept here and says so", unit "photos and receipts are never read with a list" |
| G3 protection | App lock, roles, sealed records, backup file, Archive with Undo and "Archived", every table and everything as JSON | unit backup, store, roles, export |
| G4 data model | 26 record types, each its own sealed record (`docs/studio/data.md`) | unit "a client is one sealed record" |
| G5 integrity | A double tap records once; a stock move counts once; changes field by field with a clock | browser "a double tap records it once", unit "a replayed event counts once", "another device's change is taken field by field" |
| G6 money | Fractions inside, whole centavos for what is agreed, paid and booked; cost, markup, price and profit each named | unit "money: exact", "every price the costing gives is paid by the amount shown" |
| G7 files | Design photos and sketches, fitting photos, photos of the finished garment (quality check), receipts, the quotation PDF made again at any time from its version | browser designs, fittings, quality check, receipts |

## Phase 1
| Line | In the app | Shown by |
|---|---|---|
| 1A dashboard | Today: seven figures, each opens what it counts; latest purchases | browser "the figures of the atelier" |
| 1B clients | Every field; "Client since"; orders, quotations, designs, measurements on their page | browser clients |
| 1C measurements | The 25 listed, and any other; in and cm; dated sets, for an order if given; earlier ones kept; bust, waist and hip go to the drafting and back (the other drafting measurements: 1.56.0) | browser "dated measurement sets", unit people |
| 1D designs | All 13 fields, several photos, the 8 categories | browser designs |
| 1E materials | The 12 fabrics and 15 accessories, every field, "Sold by" and "Used in" apart | browser stock, unit units |
| 1F costing by use | Width apart from length; any amount typed; whole pieces or the part used | unit Tests 1 to 3 |
| 1G inventory | Batches with lot, place, usability, supplier, receipt; remnants; waste; low stock; batch cost, oldest first | unit Tests 6 and 7, "batches: place and usability", browser stock |
| 1H suppliers | Every field, rating, purchases, prices side by side | browser "Compare prices" |
| 1I labor | The ten activities and rates, changed, added, put away; a rate for one garment; parts of an hour | unit "labor activities", Test 4 |
| 1J three methods | Side by side while typing; every rule of the source; breakdown; markup and margin both shown | unit Test 5, "a whole costing" |
| 1K quotation | Appendix A; versions; shares and fittings changed per project; nothing internal in it | unit quote, versions |
| 1L the 13 tasks | Done one after the other in one browser test | browser `studioChecks` |

## Phase 2
| Line | In the app | Shown by |
|---|---|---|
| 2A orders | Every field: price, deposit and balance to roles with money | browser orders |
| 2B stages | The 13, changed in Settings; drafting opened with the client's measurements | browser "the owner's own production stages", "drafting from the client's measurements" |
| 2C withdrawal | Material, amount, batch; left over; wasted or damaged; more than there is, is refused | unit "a move is refused", browser stock |
| 2D fittings | Every field, photos, next appointment with its time | browser fittings |
| 2E quality | The nine checks, notes, photos; a pass moves the order on | browser quality check |
| 2F actual cost | Material, labor, overhead, the order's own expenses, against estimate and price; profit by garment | unit reports, browser "what it really cost" |

## Phase 3
| Line | In the app | Shown by |
|---|---|---|
| 3A payments | Every field; cash, bank, GCash, Maya, own methods; part payments; filled in with what is left | browser money |
| 3B, 3C owed and owing | Balance, due date, late; the whole table as CSV | unit "receivables", "payables with status" |
| 3D expenses | The 11 categories and wages; for one order if given | browser expenses |
| 3E accounting | Chart, journal, ledgers, cash and bank; money put in, taken out or moved; other entries; corrections stay in the history | unit ledger and books |
| 3F the nine reports | 1–3 Income, Balance sheet, Cash; 4 By month; 5 Expenses by category; 6 Owed to you; 7 You owe; 8 What is in stock, at cost; 9 Profit by garment, and What it really cost on each order | browser growth and books |
| 3G notes | Under every statement | browser "with the accountant and BIR notes" |

## Phase 4
| Line | In the app | Shown by |
|---|---|---|
| 4A analytics | By month, best sellers, most used materials, production, clients who came back | unit reports |
| 4B suppliers | Prices side by side; rating; quality, reliability and availability in the supplier's notes | browser prices |
| 4C clients | History, designs, measurements, colours, dates; "Repeat client" | browser clients |
| 4D marketing | Campaigns with plan and offer, posts, who asked, what each brought | browser growth |
| 4E messages | Reminder, update, ready, balance: written here, sent from the share sheet | unit messages |
| 4F roles | The six | unit roles |

## Rules, tests, documents
- The 14 costing rules: unit core, settings and versions ("a later material price change does not alter a saved quotation").
- The source's 10 tests: 1–7 in `studio-core.test.mjs`; 8 in `studio-quote.test.mjs` and the browser's quotation; 9 in `studioSyncChecks` with two phones; 10 in `studio-backup.test.mjs` and the browser.
- Appendix A and its nine features: unit quote and versions, browser quotations.
- `docs/studio/`: data, set-up, backup and restore, hosting, services and costs, instructions.

## Not built yet
1. **The regular backup that needs no hand** (G3) and **an audit record one can read** (G3): a log of every change is kept on each device since 1.49, but no page shows it. Both are in 1.56.0 with Delete.
2. **Messenger's own API** (4E): later, as the source says. It needs Meta's approval and a server.
