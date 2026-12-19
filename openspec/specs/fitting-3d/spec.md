# fitting-3d Specification

## Purpose

A quick 3D look at the drafted pattern: a body shaped to the profile's measurements with the bodice or the skirt sewn and draped on it, as CLO3D and Style3D do, in small, on the phone.

## Requirements

### Requirement: 3D fitting view
The system SHALL show the current block as a garment draped on an avatar shaped by the profile's measurements, with rotate, zoom and front, side and back views, offline after the first load.

#### Scenario: view the bodice
- **WHEN** the user opens the 3D tab
- **THEN** the avatar and the draped bodice show and can be rotated

### Requirement: Drape from the flat pieces
The system SHALL drape the garment from the drafted pieces by sewing their seams and simulating cloth against the body, stopping within a few seconds.

#### Scenario: seams close
- **WHEN** the drape finishes
- **THEN** matching seam edges meet and no garment vertex is inside the body
