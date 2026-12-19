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
