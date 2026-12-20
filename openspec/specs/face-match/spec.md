# face-match Specification

## Purpose

Matching the 3D person's face to a photo, on the phone only: face points found, the face shape and colours fitted, and a checker that says how close the match is. The photo is never uploaded or kept.

## Requirements

### Requirement: Match a face from a photo, on the device
The system SHALL find face landmarks in a chosen photo on the device, fit the person's face shape to them, sample skin, hair and eye colours, and SHALL never upload, store or log the photo.

#### Scenario: A front-facing photo
- **WHEN** the user chooses a front-facing photo of one face
- **THEN** the face shape and colours are fitted and the photo is dropped

#### Scenario: No face or a turned face
- **WHEN** the photo has no face, several faces, or a face turned over 20 degrees
- **THEN** it is refused with a hint and nothing changes

### Requirement: Match checker
The system SHALL show how well the face matches: normalised landmark errors before and after the fit, per region, the landmarks over the photo, and a verdict (Good under 4%, Fair 4 to 7%, Poor otherwise).

#### Scenario: Verdict
- **WHEN** a face rendered from known face weights is matched
- **THEN** the verdict is Good and the error after the fit is under 1%
