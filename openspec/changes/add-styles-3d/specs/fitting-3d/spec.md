## ADDED Requirements

### Requirement: Every style drapes in 3D
The 3D view SHALL drape the chosen style's own pieces, sewn by their edge kinds.

#### Scenario: Style chosen
- **WHEN** any style is chosen and the 3D view opens
- **THEN** that style's pieces SHALL be draped on the body with closed seams and no part inside the body

#### Scenario: Cannot drape
- **WHEN** draping a style fails
- **THEN** the view SHALL show a clear message and no broken mesh
