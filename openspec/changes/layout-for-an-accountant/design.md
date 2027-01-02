# Design

## Context
Pages are independent of the tabs: any page opens over the tab on screen (`nav.js`), and `find.js` says who may open it. So the layout is a matter of which tabs a role has, what each tab lists, and the words. The books are worked out from the records each time (`books.js`), nothing in them is kept.

## Goals / Non-Goals
**Goals:** someone who knows QuickBooks Online finds each thing where they expect it, under its name; the books cannot change behind a month that was closed; no role loses anything it had.
**Non-Goals:** bank feeds, taxes, payroll, a BIR-compliant invoice, several currencies. Copying QuickBooks' looks: the app keeps its own.

## Decisions
- **Tabs by role** (`roles.js`): `tabs` (what the bar shows) apart from `may` (which pages open): clients, designs, orders, costing, money. The first tab is the same view for everyone, called Dashboard or Today.
- **Words** (`terms.js`): one table with two columns. Screens that both layouts use ask it; those of the owner and accounting say the new word. Words in what a client receives do not change, and no record is touched.
- **Tables** (`table.js`): one description of the columns; a table from 900 px on, rows below. Filters, sorting and search draw the rows only, so a field keeps its focus. The total is that of everything found, not of what is shown. The action at the end of a line is the likeliest one, with the others in a menu of the device's own.
- **Expenses** lists what left a pocket: expenses, purchases of materials paid at once, and payments of bills. QuickBooks does the same; a purchase is not an expense in the books, and its line says so (Inventory).
- **Reconcile:** a record per statement: account, day, balance, and the entries ticked with their amounts. An entry's id comes from its record, so a tick stays with it. Begun and left, it goes on later. Finished only at a difference of zero. The next one begins with that balance, and looks whether the entries ticked before are still there with the same amount.
- **Close the books:** the day, who closed, and what every account came to. Before a write the store asks whether the books up to that day would change: it works them out with the change and compares. So every way in is covered, also stock costs that move through the batches. The owner is asked why, and it goes into the log and the closing. Changes from a device that did not know yet are taken, and the difference is shown with both figures.
  Rejected: looking at each record's date. A deleted purchase, or a price, can change a month whose records have other dates.
- **A correction in a closed month** goes into the books on the day it is made, as one in a month that is over (1.56.0). The record keeps its own day.
- **Statement of account:** worked out from the customer's invoices, price changes, cancellations and payments. Same paper as the quotation: its header, type and footer. It says that it is not an official invoice or receipt.
- **Recurring expenses:** the plan is a record; what is due follows from its first day and from the expenses made from it. The expense of a day has an id made from both, so two devices that confirm the same one make one expense.

## Risks / Trade-offs
- The names Customer and Client are both in the app: the Dressmaker, the Designer and the other roles keep Client. A table in the guide says which is which.
- The check before a write works out the books a second time: about as long as drawing the Money tab. It is done only when a closing exists and the record is one the books are made from.
- A device on an earlier version does not know the closing. What it records in the closed time is shown as a difference.

## Migration Plan
Ships with 1.57.0. The owner sees the new layout at the first start; the tour explains it once. Nothing is converted. Going back to 1.56 loses the new pages; reconciliations and plans wait, set aside.
