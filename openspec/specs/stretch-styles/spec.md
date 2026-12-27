# stretch-styles Specification

## Purpose

Close-fitting clothes for stretch and bias-cut fabric drafted from the class notes: the bias bodice block, the fitted sleeve, the one-piece swimsuit and the butterfly sleeve.

## Requirements

### Requirement: Bias bodice block
The app SHALL draft the bias bodice block from the client's measurements with no allowance for movement, adjusting FWL, BWL, neckline, bust point and waist–hip level as the notes give.
#### Scenario: Size 8 standard
- **WHEN** the size 8 measurements are used (bust 35 4/8, waist 28, hip 37 4/8, FWL 13 4/8, BWL 14 2/8)
- **THEN** the adjusted FWL is 12 4/8 and the BWL is 13 6/8

### Requirement: Stretch styles
The app SHALL draft the fitted sleeve, the one-piece swimsuit with full, cheeky and Brazilian backs, and the butterfly sleeve from the notes.
#### Scenario: Fitted sleeve width
- **WHEN** the armhole is 15
- **THEN** the sleeve width is 10 4/8
