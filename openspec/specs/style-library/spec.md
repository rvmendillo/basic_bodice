# style-library Specification

## Purpose

A library of garment styles chosen in a picker (families, search, live drawings), each drafted from its block, with pieces exported and checked, kept per profile and in share links.

## Requirements

### Requirement: Style picker
The system SHALL let the user choose a garment style by family and by name search, showing each style drafted from the current measurements, and SHALL keep the choice per profile and in share links.

#### Scenario: Pick a style
- **WHEN** the user picks Panel skirt
- **THEN** the panel skirt is drafted, its steps follow the block's, and its pieces are drawn

#### Scenario: Search
- **WHEN** the user types part of a style name
- **THEN** only matching styles are listed, or a note says none match

### Requirement: Style pieces
The system SHALL draft each style's pieces as closed outlines with darts as inner lines and sewing allowances per edge from the notes, none on a fold, and SHALL export and check every piece.

#### Scenario: Checks
- **WHEN** any style is drafted at Size 8, with or without allowances
- **THEN** every geometry check passes

### Requirement: New families and provenance
The style picker SHALL list the Pants, Stretch, Bustier and Kids families, and SHALL badge every style that is not from the class notes as "Not from class notes".
#### Scenario: Neckline variation
- **WHEN** the user picks a neckline variation added before its notes arrived
- **THEN** the picker and the steps show "Not from class notes"
