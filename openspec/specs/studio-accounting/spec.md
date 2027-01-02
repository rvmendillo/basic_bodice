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
The app SHALL show the journal, the ledger of each account and the chart of accounts with its balances. Statements SHALL be shown for this or last month, quarter or year, or for all.

#### Scenario: An account's ledger
- **WHEN** the owner opens the bank account for this month
- **THEN** its opening balance, each entry with its day, and its closing balance are shown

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
