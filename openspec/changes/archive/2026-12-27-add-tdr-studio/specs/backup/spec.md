## ADDED Requirements
### Requirement: Studio data in backups
Backups (manual and automatic) SHALL include the Studio's encrypted records, files and keys wrapped for this device, and restore them.
#### Scenario: Automatic backup
- **WHEN** an automatic Face ID backup runs
- **THEN** it contains the Studio records
