# offline-downloads Specification

## Purpose

How each downloadable package (class notes, voices, comic, 3D person, face matching, CAD check, styles) is downloaded for offline use or removed.

## Requirements

### Requirement: Download or remove each package
About › Downloads SHALL list each downloadable package with its size and stored state, and SHALL download or remove each one on its own.

#### Scenario: Remove a package
- **WHEN** the user taps Remove on a package
- **THEN** its files SHALL be removed from the device and download again when next used
