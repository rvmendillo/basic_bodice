# studio-accounting Specification

## Purpose

The money side of the TDR Studio: payments, receivables, payables and expenses, the double-entry books behind them, and the reports.

## Requirements

### Requirement: Payments, receivables, payables and expenses
The Studio SHALL record payments with the §3A fields (cash, bank, GCash, Maya, or own methods), linked to the client and order, partial payments allowed. Payments, expenses and bills SHALL have a date that can be chosen. It shows receivables and payables with balances, due dates and status, and expenses by the §3D categories; an expense can belong to an order. What is owed and what is paid SHALL be whole centavos, so that paying the amount shown settles it, also for records saved before.

#### Scenario: Partial payment
- **WHEN** a ₱9,500.63 deposit is paid on a ₱19,001.25 order
- **THEN** the receivable shows ₱9,500.62 remaining, status partial

#### Scenario: Paid in full
- **WHEN** an order's price was worked out as 29515/36 pesos, which shows as ₱819.86, and ₱819.86 is paid
- **THEN** the order SHALL be paid, with nothing left

#### Scenario: A supplier's bill
- **WHEN** a bill for cloth comes to a fraction of a centavo, and the amount shown is paid
- **THEN** the bill SHALL be paid

#### Scenario: A late balance
- **WHEN** an order with a balance was due yesterday
- **THEN** its receivable says late

#### Scenario: From the list of who owes what
- **WHEN** the owner taps what a client owes
- **THEN** the form of the payment opens with the balance, today's date and the method used last filled in, and one tap records it

### Requirement: Double-entry accounting and reports
Every financial event SHALL post a balanced journal entry (debits = credits) to a chart of accounts, on the day it happened. The app shows the nine §3F reports derived from the journal. The app shows that the accounting design should be reviewed by a qualified Philippine accountant before it is relied on for tax or regulatory reporting, and that no quotation or receipt is a BIR-compliant sales invoice.

#### Scenario: A payment posts
- **WHEN** a payment is recorded
- **THEN** cash (or bank) is debited and accounts receivable credited by the same amount, and the trial balance stays balanced

#### Scenario: Cloth used last month
- **WHEN** cloth was withdrawn for an order on the 28th and the order is delivered on the 5th
- **THEN** the material cost is posted on the 28th

### Requirement: Receive payment where money is owed
Each order with a balance SHALL offer Receive payment, on the order and in the list of who owes what, to the roles that see money. The balance, today's date and the method used last SHALL be filled in. When an order becomes Delivered with money still owed, the app SHALL say how much is owed and offer to record it.

#### Scenario: Paid on delivery
- **WHEN** an order with a balance is marked Delivered, and the filled-in payment is saved
- **THEN** the payment SHALL be recorded once, and the order SHALL show as paid

#### Scenario: An order without a price to pay
- **WHEN** an order was agreed at ₱0
- **THEN** it SHALL show as paid, and the books and statements SHALL still open

#### Scenario: More than is owed
- **WHEN** a payment is typed that is more than what is left
- **THEN** the app SHALL ask before it records it

#### Scenario: Delivered by someone without money access
- **WHEN** a seamstress marks the order Delivered
- **THEN** no amount SHALL be shown to them

### Requirement: The books on screen
The app SHALL show the journal, the ledger of each account and the chart of accounts with its balances. Statements SHALL be shown for this or last month, quarter or year, for all, or from one day to another.

#### Scenario: An account's ledger
- **WHEN** the owner opens the bank account for this month
- **THEN** its opening balance, each entry with its day, and its closing balance are shown

#### Scenario: Days of one's own
- **WHEN** a statement is asked for from 15 January to 14 February
- **THEN** it has what is dated on those days and between them, and nothing else

### Requirement: Entries of the owner's own
Money the owner puts in or takes out, and other entries, SHALL be recorded, and SHALL balance.

#### Scenario: Money put in
- **WHEN** the owner puts ₱20,000 of their own into the bank account
- **THEN** the bank account and the owner's equity both grow by it, and no income is shown

### Requirement: Corrections keep the history
A payment, expense, bill or entry recorded wrongly SHALL be corrected, voided with a reason, or deleted. A voided one SHALL stay in the list at ₱0.00 and in the journal, and an entry on the day of the voiding takes it back, so a month that is over does not change. A deleted one SHALL leave the list and the books as if it had never been there, and the log keeps it. What happened otherwise is voided; what never happened is deleted, and the app SHALL say so where one chooses.

#### Scenario: Cancelled next month
- **WHEN** a payment of December is voided in January
- **THEN** December's statements are as they were, and January shows the amount taken back

#### Scenario: Corrected next month
- **WHEN** a payment of ₱5,000.00 of December is corrected to ₱6,000.00 in January
- **THEN** December's statements are as they were, and January has the ₱1,000.00

#### Scenario: Recorded twice
- **WHEN** an expense that was recorded twice is deleted
- **THEN** it is in no list, no total and no statement, and the log says who deleted it and what it was

### Requirement: Reports with a period and an export
Reports SHALL offer Profit and Loss, Balance Sheet, Cash Flow, A/R Aging, A/P Aging, General Ledger, Trial Balance, Journal, Chart of Accounts, Audit Log and the atelier's own. Each SHALL say for which period it is, and SHALL be saved as a table for a spreadsheet. Aging SHALL sort what is owed by how long it is overdue: not due yet, 1 to 30 days, 31 to 60, 61 to 90, and more.

#### Scenario: Who owes what, and since when
- **WHEN** a customer owes ₱5,000.00 since 40 days and ₱2,000.00 that is not due yet
- **THEN** A/R Aging has ₱2,000.00 in "Not due yet", ₱5,000.00 in "31 to 60 days" and ₱7,000.00 in all, for that customer

### Requirement: Reconcile an account
Cash, bank and each e-wallet SHALL be reconciled with their statements: the app shows the balance it begins with, the person types the statement's last day and balance and ticks what is on it, and the app says what is still different. It SHALL be finished only when that is zero. What was ticked SHALL be marked where it is listed. Unfinished, it SHALL be there to go on with. The last one of an account SHALL be undone by deleting it.

#### Scenario: A statement that fits
- **WHEN** everything on the bank's statement of 31 January is ticked and its balance is ₱48,250.00 as typed
- **THEN** the difference is ₱0.00, it is finished, and February's begins with ₱48,250.00

#### Scenario: Changed afterwards
- **WHEN** an entry that was ticked in a finished reconciliation is deleted
- **THEN** the next one says so before it begins, names the entry and its amount, and how far the beginning is off

### Requirement: Close the books
The books SHALL be closed up to a day by the owner or accounting, and opened again or moved back only by the owner. Afterwards nothing that would change the books up to that day SHALL be recorded, changed, brought back or deleted, except by the owner, who says why. The reason SHALL be in the Audit log. What changed in the closed time all the same, by a device that did not know yet, SHALL be shown with both figures.

#### Scenario: Too late for December
- **WHEN** December is closed and accounting records an expense dated 30 December
- **THEN** nothing is recorded, and the form says up to when the books are closed and what can be done

#### Scenario: The owner does it all the same
- **WHEN** the owner records it and says why
- **THEN** it is recorded, and the log has the reason

#### Scenario: A correction after closing
- **WHEN** the amount of a payment of a closed month is corrected
- **THEN** the closed month stays as it was, and the difference is in the books on the day of the correction

### Requirement: Statement of account
For a customer and a period the app SHALL make a statement: what was open before, each invoice, change, cancellation and payment with its day and the balance after it, what is owed at the end, and since when. It SHALL be a PDF on the quotation's paper, shared, printed and saved as a quotation is, and logged. It SHALL say that it is not an official invoice or receipt.

#### Scenario: Two orders and three payments
- **WHEN** a statement is made for a customer with two invoices and three payments in the period
- **THEN** it has five lines in the order of their days, and its last balance is what the customer owes that day

### Requirement: Recurring expenses
An expense that comes back SHALL be planned once: what for, how much, paid how, how often and from which day. On its day the Dashboard SHALL propose it. It SHALL be recorded only after the person confirms it, with another amount or day if they choose, or be skipped. Each day SHALL be recorded once, also when two devices confirm it.

#### Scenario: The rent
- **WHEN** rent of ₱12,000.00 is planned for the 1st of each month, and it is 3 February
- **THEN** the Dashboard proposes February's rent, and one tap and Save record it with its day

#### Scenario: Two months away
- **WHEN** nobody opened the Studio in January
- **THEN** both January's and February's are proposed, each by itself
