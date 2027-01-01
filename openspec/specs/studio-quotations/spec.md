# studio-quotations Specification

## Purpose

Quotations for clients: made from a costing, edited, kept in versions, and sent as a PDF that never shows what the garment costs the atelier.

## Requirements

### Requirement: Client quotation PDF
The Studio SHALL generate a quotation PDF with the §1K client fields and TDR Atelier branding. It SHALL NOT contain supplier prices, internal material costs, labor rates, profit or internal notes. The PDF is readable on iPhone, iPad and desktop, and stored for later retrieval.
#### Scenario: Internal costs hidden
- **WHEN** a quotation PDF is made
- **THEN** its text has the client, the garment, the price and the terms, and none of the purchase prices, rates or profit

### Requirement: Revisions keep history
A revision SHALL make a new version and keep the earlier versions with their original calculations and chosen method. A later material price change does not alter a saved quotation. Payment terms (default 50/30/20) and fittings (default 2) are editable per project.
#### Scenario: Price changes after quoting
- **WHEN** a material's price changes after a quotation was saved
- **THEN** the saved quotation and its calculation are unchanged

### Requirement: Quotation editor
The Studio SHALL generate a quotation from a costing. Before sending, the owner edits the garment details, adds or removes services and inclusions, prices additional services, sets the validity and the payment schedule, and adds a reference photo or sketch (redrawn without metadata, stored encrypted).
#### Scenario: Payment schedule
- **WHEN** the total is ₱27,171.00 with 50/30/20
- **THEN** the schedule reads ₱13,585.50, ₱8,151.30 and ₱5,434.20

#### Scenario: Status and sharing
- **WHEN** a quotation is saved, sent, approved or declined
- **THEN** its status is kept with each version, and Print, Email and Share (Messenger through the share sheet) are offered

### Requirement: Appendix A layout
The quotation PDF SHALL follow story 11.0 Appendix A, with TDR Atelier branding, the garment image and the total highlighted, and SHALL print the peso sign correctly.
#### Scenario: The peso sign
- **WHEN** a quotation PDF is made
- **THEN** every amount shows ₱, never a missing-glyph box or a question mark

### Requirement: Amounts that add up
Each price on a quotation SHALL be whole centavos. The garment and its services SHALL add up to the total, and the payment schedule SHALL add up to the total.

#### Scenario: A price with a fraction
- **WHEN** a quotation has a garment worked out as ₱819.8611 and a service of ₱100.005
- **THEN** it SHALL show ₱819.86 and ₱100.01, the total ₱919.87, and payments that add up to ₱919.87
