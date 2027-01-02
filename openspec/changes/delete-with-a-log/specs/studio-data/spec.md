## REMOVED Requirements

### Requirement: Audit log and no silent loss
**Reason**: Replaced by the capability `studio-audit-log` and by "Delete, and bring back" below (constitution VII, 1.7.0).
**Migration**: What was logged is taken over. Archived records stay archived.

## ADDED Requirements

### Requirement: Delete, and bring back
Whoever may change a record SHALL be able to delete it. A deleted record SHALL leave every list, total, stock figure, statement and export at once, on every device. It SHALL stay sealed in the store with who deleted it, when and why, so that it can be brought back as it was: at once with Undo, and later from the Audit log.
#### Scenario: Deleted and brought back
- **WHEN** an expense is deleted and then brought back
- **THEN** the lists, the totals and the books are exactly as before it was deleted

#### Scenario: A device with an earlier version
- **WHEN** a record is deleted here and another device still runs 1.55
- **THEN** it counts for nothing there either, as an archived record; a list of that version that also has cancelled records (payments, expenses, stock) shows it as cancelled

#### Scenario: A number is given once
- **WHEN** a quotation or one of its versions is deleted, and another one is made
- **THEN** the new one has the next number, not the number of the deleted one

### Requirement: What belongs to a record
Before a record is deleted that others belong to, the app SHALL name them with their number. What makes no sense without it SHALL go with it; what may stay SHALL go only when the person says so. All of them SHALL come back together. A deletion that would leave the stock impossible SHALL be refused, naming what stands in the way.
#### Scenario: An order with payments
- **WHEN** an order with two payments and three hours of labor is deleted
- **THEN** the app names them before, all of them leave the lists and the books, and bringing the order back brings all of them back

#### Scenario: One version of a quotation
- **WHEN** a later version of a quotation is deleted, and no order was made from it
- **THEN** the other versions stay, and the page shows the newest of them

#### Scenario: Fabric that was already used
- **WHEN** a purchase is deleted whose fabric an order has used
- **THEN** the app names that order and deletes nothing, until the use was deleted or voided
