# studio-accounting Specification

## Purpose

The money side of the TDR Studio: payments, receivables, payables and expenses, the double-entry books behind them, and the reports.

## Requirements

### Requirement: Payments, receivables, payables and expenses
The Studio SHALL record payments with the §3A fields (cash, bank, GCash, Maya, or a custom method), linked to the client and order, partial payments allowed. It shows receivables and payables with balances and status, and expenses by the §3D categories. What is owed and what is paid SHALL be whole centavos, so that paying the amount shown settles it, also for records saved before.
#### Scenario: Partial payment
- **WHEN** a ₱9,500.63 deposit is paid on a ₱19,001.25 order
- **THEN** the receivable shows ₱9,500.62 remaining, status partial

#### Scenario: Paid in full
- **WHEN** an order's price was worked out as 29515/36 pesos, which shows as ₱819.86, and ₱819.86 is paid
- **THEN** the order SHALL be paid, with nothing left

#### Scenario: A supplier's bill
- **WHEN** a bill for cloth comes to a fraction of a centavo, and the amount shown is paid
- **THEN** the bill SHALL be paid

### Requirement: Double-entry accounting and reports
Every financial event SHALL post a balanced journal entry (debits = credits) to a chart of accounts. The app shows the general ledger, and the nine §3F reports derived from the journal. The app shows that the accounting design should be reviewed by a qualified Philippine accountant before it is relied on for tax or regulatory reporting, and that no quotation or receipt is a BIR-compliant sales invoice.
#### Scenario: A payment posts
- **WHEN** a payment is recorded
- **THEN** cash (or bank) is debited and accounts receivable credited by the same amount, and the trial balance stays balanced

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
