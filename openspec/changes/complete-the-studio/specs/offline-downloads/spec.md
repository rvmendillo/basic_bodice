## ADDED Requirements

### Requirement: A part that did not load is tried again
Parts of the app that load when they are first needed (the 3D view, face matching, the styles, the Studio, the exact geometry) SHALL be tried again the next time they are needed when they could not be loaded, without closing the app. The app SHALL say in plain words that a part is missing and what helps.

#### Scenario: 3D without a connection
- **WHEN** the 3D view is opened for the first time without a connection
- **THEN** the app SHALL say that a part could not be loaded and to connect to the internet
- **AND** with the connection back, the next tap SHALL open it
