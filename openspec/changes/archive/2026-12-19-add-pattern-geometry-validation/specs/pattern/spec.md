## ADDED Requirements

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
