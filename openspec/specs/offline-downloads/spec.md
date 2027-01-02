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

### Requirement: A part that did not load is tried again
Parts of the app that load when they are first needed (the 3D view, face matching, the styles, the Studio, the exact geometry) SHALL be tried again the next time they are needed when they could not be loaded, without closing the app. The app SHALL say in plain words that a part is missing and what helps.

#### Scenario: 3D without a connection
- **WHEN** the 3D view is opened for the first time without a connection
- **THEN** the app SHALL say that a part could not be loaded and to connect to the internet
- **AND** with the connection back, the next tap SHALL open it
