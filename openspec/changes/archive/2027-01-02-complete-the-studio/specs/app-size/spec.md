## MODIFIED Requirements

### Requirement: The app shell within its budget
The system SHALL keep the files cached at install (the app shell) within 520 KB gzipped, as published. The shell SHALL hold every module of the app, so that a version is always whole on the device, and an update SHALL download only the files that changed. Files that only the installation itself needs, such as the large icons, SHALL NOT be in it.

#### Scenario: A feature added
- **WHEN** the published build is measured
- **THEN** the app shell SHALL be at most 520 KB gzipped
