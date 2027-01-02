# Proposal

## Why
Story 11.2. The owner asked to "finish all specs", to see what was unfinished in them, and to "improve the ui and ux as a whole" (audit, then fix). Story 11.0 was checked line by line against the app: phases 1 to 4 are there in outline, but many fields, dates, corrections, books and exports are not. Every form also stood open above its list, and recording one thing cleared what was half typed elsewhere.

## What Changes
- **Screens:** lists first. A form opens under its "Add…" row, and what is half typed stays through every redraw and sync. Long lists can be searched. The Studio has its own tour and Help.
- **Today** names what needs doing (low materials, fittings, deliveries, late balances, work assigned to you) and opens its place.
- **Clients and designs:** measurement sets have a date and an order, and can be put away. A design library with every field of §1D, with or without a client.
- **Costing and stock:** materials, batches and suppliers open and can be changed. Rates, percentages, multipliers and each material's markup are the owner's own. A costing shows how each price is made up, takes an override with a note, and can be kept.
- **Quotations and orders:** each version is a record of its own. Estimated completion and fittings included. An order shows its deposit, balance, measurement set, design and people; overhead and its own expenses are in the actual cost.
- **Money:** dates, due dates, own payment methods; a payment, expense, bill or stock move can be cancelled and stays in the history. Statements for a period; journal, ledgers and chart of accounts on screen; money the owner puts in or takes out.
- **Growth:** a plan of posts; reminders, updates and balances as text for the share sheet.
- **Data:** every table as CSV, everything as JSON. (The Studio in the automatic backups moved to 1.56.0, where each device gets its own encrypted copy.)
- **Approved devices:** a clear row per device, and Edit in three groups.

Constitution: VII (exact money, history never rewritten, finance records sealed apart, made-up data in tests), VI (photos redrawn without metadata and sealed), V (backups wrapped by the Face ID key), IV (phone, both orientations, offline), II (tests).

## Capabilities

### New Capabilities
- `studio-screens`: how the Studio's lists, forms, search, tour and Help behave.

### Modified Capabilities
- `app-size`: the first download holds every module, within 520 KB; the large icons are not in it.
- `studio-atelier`: dated sets that can be put away, the design library, suppliers that open, Today by name.
- `studio-costing`: own rates per garment, each material's markup, how a price is made up, costings kept.
- `studio-inventory`: materials and batches that open, purchases with a date and a receipt, moves cancelled, stock counted.
- `studio-quotations`: versions made on two devices, completion and fittings.
- `studio-production`: what an order shows, two orders from one quotation, overhead and extras in the actual cost.
- `studio-accounting`: dates, corrections, own methods, periods, books on screen, own entries.
- `studio-growth`: a plan of posts, messages about an order.
- `studio-data`: exports of everything.
- `studio-roles`: work assigned to a person.
- `class-notes-vault`: the Approved devices page.
- `layout`: every screen fits and is audited; the Designer's drawings appear by themselves.
- `offline-downloads`: a part that did not load is tried again.

## Impact
- `js/studio/*`: a module per tab in place of `more-ui.js`; new rules in `books.js`, `records.js`, `settings.js`, `versions.js`, `export.js`, `message.js`, `measures.js`; `js/backup.js`, `js/app.js`, `js/tour.js`, `index.html`, `css/styles.css`.
- New record types (`version`, `post`, `document`) and fields. Records from before are read as they are; nothing is converted. A device still on 1.54 sets aside types it does not know and reads them once updated.
- No change to the vault, users-file or lock formats, to device keys, or to the sync's files.
