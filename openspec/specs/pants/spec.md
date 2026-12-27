# pants Specification

## Purpose

Pleated pants and jeans drafted from the class notes, with their bootleg, low-waist and jumpsuit versions, pockets, facings, fly and belt loops.

## Requirements

### Requirement: Pants blocks
The app SHALL draft pleated pants and jeans from waist, hip, riser, waist–knee, waist–hem, knee and hem measurements, with front and back on one crease line.
#### Scenario: Jeans waist outseam
- **WHEN** the waist is 28
- **THEN** the front waist outseam is 7 3/8

#### Scenario: Pleated back riser inseam
- **WHEN** the hip is 37 4/8 (40 with the notes' 2 4/8 ease)
- **THEN** the back riser inseam is 7 5/8 (to the eighth)

### Requirement: Pants styling and details
The app SHALL offer bootleg, low waist and jumpsuit styling, the pocket, facing and fly pieces, and the belt-loop marks.
#### Scenario: Jumpsuit
- **WHEN** the jumpsuit is drafted on the pleated pants
- **THEN** the bodice reaches 2 below the waist and the pants are 2 shorter

#### Scenario: Belt loops
- **WHEN** the jeans are drafted
- **THEN** belt-loop marks sit halfway between inseam and outseam at the front waist, at the side seam, and 1 4/8 from the back inseam

#### Scenario: Fly
- **WHEN** the jeans fly is drafted
- **THEN** it is 1 4/8 wide and 6 long
