## ADDED Requirements

### Requirement: Native drafting equal to the web
The system SHALL draft the basic bodice and skirt blocks natively in Swift with the same results as the web engine.

#### Scenario: Golden match
- **WHEN** the Swift engine drafts the golden sizes
- **THEN** every point and step value equals the web engine's to 1e-9 inch

### Requirement: Native screens and exports
The system SHALL offer Measure, Steps, Pattern and Export screens in SwiftUI with PDF, PNG and DXF-AAMA export through the share sheet.

#### Scenario: Export DXF
- **WHEN** the user exports DXF
- **THEN** the share sheet offers a DXF-AAMA file with one block per piece
