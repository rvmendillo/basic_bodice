## ADDED Requirements

### Requirement: The app shell within its budget
The system SHALL keep the files cached at install (the app shell) within 320 KB gzipped, as published. It SHALL load features used rarely (Match my face, publishing) on first use.

#### Scenario: A feature added
- **WHEN** the published build is measured
- **THEN** the app shell SHALL be at most 320 KB gzipped
