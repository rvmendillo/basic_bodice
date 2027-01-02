# studio-inventory Specification

## Purpose

Materials and stock in the TDR Studio: units bought and used, purchase batches with their own cost, remnants, wastage and low stock.

## Requirements

### Requirement: Materials with separate units
Each material SHALL have a purchase unit and a consumption unit (for example yard and inch, 100 g and gram), and fabric width recorded apart from length. Conversion SHALL be exact.
#### Scenario: Chiffon
- **WHEN** chiffon at ₱250 a yard, 60" wide, is consumed for 45 linear inches
- **THEN** the actual cost is ₱312.50 and, with a 15% markup, the selling value is ₱359.38

#### Scenario: Zipper, partial and whole
- **WHEN** a ₱60, 24" zipper is consumed for 20"
- **THEN** the partial cost is ₱50, and whole-unit consumption charges ₱60

#### Scenario: Beads
- **WHEN** 15 g of beads bought at ₱180 per 100 g are used
- **THEN** the cost is ₱27

### Requirement: Purchase batches, remnants, wastage and valuation
Each purchase SHALL be its own batch, with the fields of §1G. Consumption names its batch; when none is named, FIFO applies. Historical batch costs are never changed. A remnant stays in its batch as remaining quantity and never counts as a new purchase. Wastage and damage are recorded once. A low-stock alert fires at the reorder level.
#### Scenario: The same fabric bought twice
- **WHEN** dusty blue organza is bought twice at different prices
- **THEN** both batches stay visible, the stock is their sum, each keeps its cost, and a withdrawal shows its batch

#### Scenario: Remnant
- **WHEN** fabric is withdrawn and the usable remnant recorded
- **THEN** the stock rises by the remnant only within its batch, and no purchase is added

### Requirement: Materials and batches that open
A material SHALL open to all its fields of story 11.0 §1E, its batches and its moves, and SHALL be changed there. Its purchase unit SHALL stay as it is once something was bought, for the recorded quantities are in it. Each batch SHALL keep its lot, place, usability, note and a photo or PDF of its receipt. A batch marked not usable SHALL not be offered or counted as stock on hand; its cost stays.

#### Scenario: Not usable
- **WHEN** a batch of 3 yards is marked not usable
- **THEN** the material shows 3 yards less to use, and a withdrawal does not take from it

### Requirement: Purchases with their day and payment
A purchase SHALL have a date, a supplier, and how it was paid: a payment method, on account with a due date, or already owned (posted to the owner's equity). A quantity can be typed in the purchase unit or in the unit the material is used in.

#### Scenario: Bought on account
- **WHEN** 2 yards are bought on account, due on the 30th
- **THEN** the supplier's bill is in the payables with that due date

### Requirement: Stock counted and put right
Counting the stock SHALL take what is really there; the app works out the difference and records it with a note. A move recorded by mistake SHALL be voided, and stays in the history, or deleted, when nothing recorded later needs it. Where something needs it, the app SHALL say what.

#### Scenario: Counted less
- **WHEN** a batch shows 5 yards and the owner counts 4.5
- **THEN** a correction of 0.5 yards less is recorded, with the note

#### Scenario: Needed later
- **WHEN** the owner voids or deletes a purchase whose cloth was used for an order
- **THEN** it is refused, and the app names the order
