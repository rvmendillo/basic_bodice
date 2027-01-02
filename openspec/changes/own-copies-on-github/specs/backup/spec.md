## MODIFIED Requirements

### Requirement: Studio data in backups
The automatic copy on GitHub and the Studio's own backup file SHALL include the Studio's encrypted records, files, log and keys, and restore them. The ten automatic backups on the device SHALL hold the profiles; the records on that device keep their own earlier states.

#### Scenario: Automatic backup
- **WHEN** an automatic copy to GitHub is made
- **THEN** it contains the Studio's records, photos and log that the person's role sees

#### Scenario: A backup from before
- **WHEN** a backup file or an automatic backup from an earlier version is restored
- **THEN** it opens as before
