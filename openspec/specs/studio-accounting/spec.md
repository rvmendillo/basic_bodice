# studio-accounting Specification

## Purpose

The money side of the TDR Studio: payments, receivables, payables and expenses, the double-entry books behind them, and the reports.

## Requirements

### Requirement: Payments, receivables, payables and expenses
The Studio SHALL record payments with the §3A fields (cash, bank, GCash, Maya, or a custom method), linked to the client and order, partial payments allowed. It shows receivables and payables with balances and status, and expenses by the §3D categories.
#### Scenario: Partial payment
- **WHEN** a ₱9,500.63 deposit is paid on a ₱19,001.25 order
- **THEN** the receivable shows ₱9,500.62 remaining, status partial

### Requirement: Double-entry accounting and reports
Every financial event SHALL post a balanced journal entry (debits = credits) to a chart of accounts. The app shows the general ledger, and the nine §3F reports derived from the journal. The app shows that the accounting design should be reviewed by a qualified Philippine accountant before it is relied on for tax or regulatory reporting, and that no quotation or receipt is a BIR-compliant sales invoice.
#### Scenario: A payment posts
- **WHEN** a payment is recorded
- **THEN** cash (or bank) is debited and accounts receivable credited by the same amount, and the trial balance stays balanced
