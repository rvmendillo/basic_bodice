## MODIFIED Requirements

### Requirement: Lock at launch
The system SHALL let each user on a device lock the whole app at launch with Face ID, Face ID plus a PIN, and/or a passphrase (at least one), keeping their profiles encrypted; or choose Notes only.

#### Scenario: Face ID and PIN only
- **WHEN** a user locks with Face ID and a PIN and no passphrase
- **THEN** launch asks for Face ID and the PIN; a wrong PIN is refused

#### Scenario: whole app
- **WHEN** a user chose Whole app
- **THEN** launch shows the profile screen, then their way in
