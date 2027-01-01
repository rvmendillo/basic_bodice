## MODIFIED Requirements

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

## ADDED Requirements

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
