# studio-production Specification

## Purpose

From an approved quotation to a delivered garment: orders, stages, materials drawn, fittings, quality checks and the actual cost.

## Requirements

### Requirement: Orders and production stages
An approved quotation SHALL become an order with the fields of story 11.0 §2A. Orders move through the 13 customisable production stages, and the pattern-drafting stage opens this app's drafting with the client's measurements.
#### Scenario: Quotation approved
- **WHEN** the owner marks a quotation approved and converts it
- **THEN** an order is made with the quotation's price, the client's latest measurements and stage 1

### Requirement: Withdrawal, fittings, quality and actual costing
Material withdrawals SHALL record the material, quantity, batch, actual consumption, remnant and wastage, and are deducted exactly once. Fittings store a date, notes, adjustments, photos and the next appointment with its time. The QC checklist has the §2E items. Actual costing SHALL compare estimated and actual material, labor, overhead and the order's own extra expenses against the quotation. Overhead is the quotation's own percentage of the labor, or the owner's setting.

#### Scenario: Withdrawal applied once
- **WHEN** the same withdrawal is saved twice (a double tap, or a sync replay)
- **THEN** the stock is deducted once

#### Scenario: Extra expenses
- **WHEN** ₱800 of beading by an outside worker is recorded as an expense for an order
- **THEN** the order's actual cost has it, and its profit is ₱800 less

### Requirement: What an order shows
An order SHALL show its stage, quotation and version, measurement set, design, delivery date, estimated completion, and the people it is assigned to; to roles with money also its price, deposit and balance. When two orders were made from one quotation, both SHALL say so. An order SHALL be cancelled with a reason, kept in the history, and can be brought back.

#### Scenario: Two devices make the order
- **WHEN** two devices offline each make the production order of the same approved quotation
- **THEN** after the sync there is one order

#### Scenario: Deposit status
- **WHEN** a ₱13,585.50 deposit is due and ₱10,000 was paid
- **THEN** the order says that ₱3,585.50 of the deposit is missing
