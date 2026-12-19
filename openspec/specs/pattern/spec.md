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

### Requirement: Pattern geometry is checked
The system SHALL check every drafted pattern and show the result under the drawing: each piece is a closed, valid shape with area, no edge crosses another, the seam allowance surrounds the piece and is no wider than set, and the waist band covers the waist and its overlap (errors); side seams and dart legs match within 1/8" (warnings to true before cutting).

#### Scenario: Size 8 passes
- **WHEN** the Size 8 bodice or skirt is drafted
- **THEN** the line under the pattern says every check passed

#### Scenario: Any figure
- **WHEN** a pattern is drafted for any figure in the supported range
- **THEN** no piece has an error, and length differences show only as warnings

### Requirement: Full CAD check on demand
The system SHALL offer a Full CAD check that rebuilds every piece in OpenCascade (valid face, area and edge lengths agree) and audits the exported DXF with ezdxf, downloading those engines only when asked and keeping them for offline use.

#### Scenario: Full CAD check
- **WHEN** the user taps Full CAD check
- **THEN** after the one-time download, the app reports OpenCascade and ezdxf results for the current pattern
