## ADDED Requirements

### Requirement: Everything offline on request
The system SHALL let the user store every file the app can download (the CAD engines and the encrypted notes) for offline use in one step, showing progress and the space used, and SHALL then run the Full CAD check and open the notes with no internet.

#### Scenario: Download everything
- **WHEN** the user taps Download everything for offline and later loses the connection
- **THEN** the Full CAD check runs and the notes open offline

### Requirement: Performance budgets
The system SHALL keep within its performance budgets on an emulated iPhone with a 4x slower CPU: first contentful paint within 1.8 s, largest within 2.5 s, first load within 300 KB gzipped, and a changed measurement drafted, checked and drawn within 300 ms.

#### Scenario: A slow phone
- **WHEN** the published build loads on the emulated, slowed iPhone
- **THEN** every budget holds
