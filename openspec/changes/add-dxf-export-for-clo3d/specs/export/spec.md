## ADDED Requirements

### Requirement: For CLO3D and Style3D
The system SHALL export the pattern pieces as DXF-AAMA for import into CLO3D and Style3D, one block per piece, in inches, with the cut line, grainline and the piece name and size.

#### Scenario: DXF export
- **WHEN** the user taps For CLO3D / Style3D
- **THEN** a DXF-AAMA file with one block per piece downloads and reads back with the same outlines
