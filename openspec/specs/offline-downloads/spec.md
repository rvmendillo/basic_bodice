# offline-downloads Specification

## Purpose

How each downloadable package (class notes, voices, comic, 3D person, face matching, CAD check, styles) is downloaded for offline use or removed.

## Requirements

### Requirement: Download or remove each package
About › Downloads SHALL list each downloadable package with its size and stored state, and SHALL download or remove each one on its own.

#### Scenario: Remove a package
- **WHEN** the user taps Remove on a package
- **THEN** its files SHALL be removed from the device and download again when next used

### Requirement: Keeping everything downloaded is a choice
The larger downloads SHALL be fetched by themselves only when Keep everything downloaded is on. It SHALL be off until switched on, and SHALL say how much it downloads. Updating the app itself SHALL NOT depend on it.

#### Scenario: Off
- **WHEN** Keep everything downloaded is off and a new version starts
- **THEN** only the app itself SHALL have been downloaded, and packages already on the device SHALL stay
