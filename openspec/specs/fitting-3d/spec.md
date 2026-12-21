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

### Requirement: A realistic, customizable person
The system SHALL show the draped garment on a textured person (skin, eyes, eyebrows, eyelashes, hair), female or male, shaped to the measurements, and SHALL let the user choose the body, the hairstyle and the hair, skin, eye and fabric colours with an sRGB + alpha colour picker, kept per profile.

#### Scenario: Customize
- **WHEN** the user picks a hairstyle and types `#3d5a8080` for the fabric
- **THEN** that hair is shown and the fabric is blue and half transparent, and the same look returns after a reload

### Requirement: Every style drapes in 3D
The 3D view SHALL drape the chosen style's own pieces, sewn by their edge kinds.

#### Scenario: Style chosen
- **WHEN** any style is chosen and the 3D view opens
- **THEN** that style's pieces SHALL be draped on the body with closed seams and no part inside the body

#### Scenario: Cannot drape
- **WHEN** draping a style fails
- **THEN** the view SHALL show a clear message and no broken mesh
