## ADDED Requirements

### Requirement: Smallest files at full quality
The system SHALL deliver every file at the smallest size that keeps its quality: minified code and markup on the published site, no repository-only files there, vendor bundles holding only what the app uses, speech in AAC at 32 kbps, and large engines downloaded only on demand.

#### Scenario: Published site
- **WHEN** the site is published
- **THEN** it holds only the files the app serves, minified, and the app works exactly as from the repository
