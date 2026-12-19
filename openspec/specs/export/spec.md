# export Specification

## Purpose
Saving, printing and handing off the pattern: images, PDFs and files for 3D tools.

## Requirements

### Requirement: Image and PDF exports
The system SHALL export PNG, SVG, a PDF scaled to fit, a tiled full-size PDF on letter or A4, and a steps PDF.

#### Scenario: tiled PDF
- **WHEN** the user exports Full size 1:1, tiled
- **THEN** the pages print at 100% with a 1 inch test square and an assembly map
