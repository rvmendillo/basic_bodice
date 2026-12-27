## ADDED Requirements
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
