# Proposal

## Why
Story 11.7. The owner worked as an accountant with QuickBooks and asked to "optimize the studio ui for a previous accountant used to working on quickbooks software". They chose the layout of QuickBooks Online for the owner and accounting, with Reconcile, Close the books, Customer statement (PDF) and Recurring expenses.

## What Changes
- **Places:** the owner and accounting get Dashboard, Sales, Expenses, Reports and Atelier in place of Today, Clients, Costing, Orders and Money. On a wide screen they are a menu on the left with **+ New** on top. The other roles keep their Studio as it is.
- **Words,** in the app only: customer, vendor, estimate, invoice, bill. What a client gets is still a quotation, and a statement of account.
- **Lists** have filters, sorting and totals. On a wide screen they are tables with what one can do at the end of each line.
- **Reports** with a period and an export each, among them A/R and A/P aging, the general ledger and the trial balance on pages of their own.
- **Reconcile** an account with its statement. **Close the books** up to a day. **Statement of account** for a customer as a PDF. **Recurring expenses,** proposed on their day and recorded once confirmed.
- **BREAKING (who sees what):** accounting sees the customers with their contact, measurements and fittings, and may change their contact. Before, accounting had no Clients tab.

Constitution: VII (money exact, a closed month stays as it was, everything in the log, sealed by role), IV (phone, both orientations, offline, 44 px), II (tests), V (no new network, no new secrets).

## Capabilities

### New Capabilities
None: the Studio's own specs take it in.

### Modified Capabilities
- `studio-screens`: the places for the owner and accounting, the Dashboard, tables, the words.
- `studio-accounting`: reconciling, closing, statements, recurring expenses, aging, each report with a period and an export.
- `studio-roles`: what accounting may open.

## Impact
- New in `js/studio/`: `terms.js` (words), `table.js`, `dashboard-ui.js`, `sales-ui.js`, `expenses-ui.js`, `reports-ui.js`, `reconcile.js` and `-ui.js`, `closing.js`, `statement.js` and `-ui.js`, `recurring.js` and `-ui.js`. Changed: `roles.js`, `find.js`, `ui.js`, `kit.js`, `store.js` (a check before a write), `records.js`, `books.js`, `money-ui.js`, `books-ui.js`; `index.html`, `css/styles.css`, `js/app.js`, `js/tour.js`.
- New record types `reconcile` and `recurring` (money scope), and a setting `closing`. Versions before this one set the new types aside and go on working.
- No change to any stored format.
