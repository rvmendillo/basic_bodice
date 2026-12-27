# childrens-wear Specification

## Purpose

Clothes for children, from toddler to junior sizes, drafted by the class notes on a child's own measurements and shown on a child's body.

## Requirements

### Requirement: Children's blocks in centimetres
The app SHALL draft children's skirt, bodice, pants and sleeve blocks in cm for toddlers, children and junior sizes.
#### Scenario: Junior girls bodice
- **WHEN** the size 10 bust is 70 cm
- **THEN** the front bust is 18.5 cm and the back bust is 16.5 cm

#### Scenario: Toddler skirt
- **WHEN** the size 2 waist is 48 cm
- **THEN** the waist line is 13 cm

### Requirement: Grading and enlargement
The app SHALL apply the notes' grading steps and the close, loose and jacket enlargement tables per age group.
#### Scenario: Children loose fit
- **WHEN** a children's bodice is enlarged for a loose fit
- **THEN** the underarm is lowered 3.25 cm and the bust goes out 2.75 cm
