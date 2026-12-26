## ADDED Requirements

### Requirement: Every hairstyle and face change
The 3D person SHALL offer every converted MakeHuman hairstyle on either body, with each CC-BY one credited. It SHALL offer a slider for each of its face changes, and SHALL keep them with the look.

#### Scenario: A hairstyle
- **WHEN** the user picks any hairstyle
- **THEN** it SHALL be shown on the person, and kept

#### Scenario: A face change
- **WHEN** the user moves a Face shape slider
- **THEN** the person SHALL be reshaped, and the value kept

### Requirement: Teeth and tongue
The person SHALL have teeth and a tongue behind the lips that follow the jaw shapes.

#### Scenario: Jaw open
- **WHEN** jawOpen is applied
- **THEN** the teeth and tongue SHALL move with the jaw
