# pattern Specification

## Purpose
Drafting the bodice and skirt step by step and drawing them to scale.

## Requirements

### Requirement: Steps follow the class notes
The system SHALL compute every step of Pattern 1 and Pattern 2 and the skirt block from the class notes, to the eighth of an inch.

#### Scenario: the Size 8 sample
- **WHEN** the Size 8 class values are used
- **THEN** each step matches the class notes table

### Requirement: Drawn to scale
The system SHALL draw front and back to scale with darts below the waist and a 3 inch gap, with optional seam allowance, grainline, labels, grid and line lengths.

#### Scenario: seam allowance on
- **WHEN** 5/8 inch seam allowance is chosen
- **THEN** a cutting line, the grainline and cutting notes appear
