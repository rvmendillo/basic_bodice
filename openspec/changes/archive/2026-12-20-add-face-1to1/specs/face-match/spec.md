## ADDED Requirements

### Requirement: 1:1 face shape
The system SHALL warp the matched face so that each of the 468 face points lands on the photo's point in the front view, and SHALL bake the photo on that shape.

#### Scenario: Rendered test face
- **WHEN** a face rendered from the avatar is matched
- **THEN** the worst face-point error is under 0.1 mm

### Requirement: Face geometry check
The system SHALL check the warped face (landmark error, flipped triangles, outline crossing, smoothness, unchanged neck) and show each result.

#### Scenario: Sound face
- **WHEN** the test face is matched
- **THEN** every face geometry check passes
