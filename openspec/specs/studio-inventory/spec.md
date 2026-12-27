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
