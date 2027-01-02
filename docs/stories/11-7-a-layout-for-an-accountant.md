# Story 11.7: A layout for someone who knows QuickBooks

Status: in-progress (1.57.0)
Parent: story 11.0 (Phase 3, §2 reports), after stories 11.2, 11.4 and 11.5

## Story
As the owner, who worked as an accountant with QuickBooks, I want the Studio to have the places, the words and the steps I know, so that I find everything without learning a new program.

The user asked (1 January 2027): "optimize the studio ui for a previous accountant used to working on quickbooks software", and chose: the layout of **QuickBooks Online**, for the **owner and accounting**, with **Reconcile, Close the books, Customer statement (PDF) and Recurring expenses**.

## Today
Five tabs by the work of an atelier: Today, Clients, Costing, Orders, Money. Money has its lists, books and reports in three parts. Nothing can be reconciled, a month cannot be closed, a client gets no statement, and the rent is typed every month.

## Acceptance Criteria
1. **Tabs** for owner and accounting: **Dashboard, Sales, Expenses, Reports, Atelier**. On an iPad on its side or a computer they are a menu on the left, with **+ New** on top. Designer, pattern maker, seamstress and assistant keep Today, Clients and Orders as they are, without money.
2. **Dashboard:** profit and loss for a period one chooses, what is overdue and what is not due yet, the balances of Cash, Bank, GCash and Maya, expenses by kind, today's fittings and deliveries, and what waits for a decision. Each figure opens what it counts.
3. **Sales:** Invoices (every order with its amount, balance, due date and status), Estimates (the quotations), Customers (with what they owe; their page has contact, invoices, estimates, payments, statement, measurements and fittings). **Expenses:** Expenses, Bills, Vendors.
4. **Lists** can be filtered by status, period and person, sorted by any column, and show their total. On a wide screen they are tables with an Action at the end of each line; on a phone they are the rows one knows.
5. **Reports:** Profit and Loss, Balance Sheet, Cash Flow, A/R Aging, A/P Aging, General Ledger, Trial Balance, Journal, Chart of Accounts, Audit Log, and the atelier's own. Each has a period and can be exported.
6. **Atelier:** Orders, Designs, Costing, Materials, Growth, as today.
7. **+ New** in QuickBooks' order: receive payment, estimate, statement; expense, bill, pay bill; transfer, journal entry; and the atelier's forms after them.
8. **Reconcile** an account with its statement: the balance it began with, the statement's ending balance and day, ticks at what is on it, and the difference, which must be zero to finish. What was reconciled is marked. Something reconciled that is changed, voided or deleted later is said at the next one.
9. **Close the books** up to a day. After it, nothing dated in the closed time is added, changed, voided back or deleted, except by the owner, who says why; the log keeps it.
10. **Customer statement:** a PDF for a client and a period: what was agreed, what was paid, what is still owed, and since when. It says that it is not an official BIR invoice or receipt. It can be sent, printed and saved as a quotation can, and the log keeps it.
11. **Recurring expenses:** set once (rent, internet, wages), proposed on their day on the Dashboard, and recorded only after one confirms; the amount can be changed first, or the month skipped.
12. **Charts** on the Dashboard (asked on 2 January 2027: "add visual charts for dashboard"): income beside expenses for each month, and the money there is at the end of each. A tap on a month shows its exact figures; one more opens the report they are from. Garments by stage as bars.
13. Money stays exact, and the books balance in every case. Devices on earlier versions keep working beside this one.

## Dev Notes
- Words: in the app only. What a client gets stays a Quotation (the source's Appendix A) and a Statement of account.
- QuickBooks' own pages on its menu, void and delete, and audit log: links in `docs/decisions.md`.
- New record types are set aside by versions before this one.
