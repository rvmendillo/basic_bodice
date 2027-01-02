# measurements Specification

## Purpose
Typing, checking and saving the measurements a block is drafted from.

## Requirements

### Requirement: Inches, fractions and centimetres
The system SHALL accept inches with fractions (35 4/8) and centimetres (89cm) and SHALL round to the chosen 1/8 or 1/16 inch.

#### Scenario: a fraction is typed
- **WHEN** the user types 35 4/8 for Bust
- **THEN** the value is 35.5 inches

### Requirement: Impossible values are refused
The system SHALL refuse values outside 1 to 99 inches and SHALL show which measurement to check.

#### Scenario: an impossible waist
- **WHEN** Waist is larger than Bust by more than the notes allow
- **THEN** an error names the side and the measurements, and no pattern is drawn

### Requirement: Profiles
The system SHALL keep named profiles on the device, each with its own measurements and settings, and SHALL share one by link only after the receiver confirms.

#### Scenario: a shared link is opened
- **WHEN** a link with measurements is opened
- **THEN** a preview shows, and the profile is added only on Add

### Requirement: More measurements
Measure SHALL offer, under **More measurements**, the measurements of an atelier that the drafting does not ask for (neck, wrist, inseam and the others of story 11.0 §1C), and any other by a name the person gives. They SHALL be typed as the others are, kept with the profile, and SHALL NOT change the pattern. One that the chosen style drafts with SHALL stand among the style's. The row SHALL say how many were taken.

#### Scenario: Neck and nape
- **WHEN** the person types 14 4/8 for Neck, and adds "Nape to waist" with 15 4/8
- **THEN** both are kept with the client, and the pattern stays as it was

#### Scenario: Trousers later
- **WHEN** a crotch depth was typed there, and a style is chosen that drafts with the riser
- **THEN** the style begins with the client's own

### Requirement: What nobody measured yet
A new client SHALL begin with the class's Size 8, so that a pattern can be shown at once. Each such value SHALL be in grey until somebody types the client's own, also when that is the same number. Only what was typed SHALL be taken for the client's.

#### Scenario: Only the waist
- **WHEN** a new client's waist is typed and nothing else
- **THEN** the Studio shows the waist, and no bust and no hip

#### Scenario: Reset to the sample
- **WHEN** a client's profile is reset to Size 8
- **THEN** the client has no measurements for the draft any more, in the Studio and on the other devices, and the set before it is kept with its day

#### Scenario: The same number
- **WHEN** the client's hip is measured and is exactly the sample's, and it is typed
- **THEN** it is the client's hip, no longer in grey
