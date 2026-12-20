## ADDED Requirements

### Requirement: The page keeps the device scale
The system SHALL keep the page at the device's own scale: no pinch or double-tap zoom and no zoom when a field gets focus, while the pattern and the 3D view keep their own pinch zoom.

#### Scenario: Pinch on the page
- **WHEN** the user pinches outside the pattern and the 3D view
- **THEN** the page does not zoom
