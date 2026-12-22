# offline-downloads Specification

## Purpose

TBD - created by archiving change add-notes-split-packages. Update Purpose after archive.

## Requirements

### Requirement: Download or remove each package
About › Downloads SHALL list each downloadable package with its size and stored state, and SHALL download or remove each one on its own.

#### Scenario: Remove a package
- **WHEN** the user taps Remove on a package
- **THEN** its files SHALL be removed from the device and download again when next used
