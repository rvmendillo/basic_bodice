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
Material withdrawals SHALL record the material, quantity, batch, actual consumption, remnant and wastage, and are deducted exactly once. Fittings store a date, notes, adjustments, photos and the next appointment. The QC checklist has the §2E items. Actual costing compares estimated and actual material, labor, overhead and extras against the quotation.
#### Scenario: Withdrawal applied once
- **WHEN** the same withdrawal is saved twice (a double tap, or a sync replay)
- **THEN** the stock is deducted once
