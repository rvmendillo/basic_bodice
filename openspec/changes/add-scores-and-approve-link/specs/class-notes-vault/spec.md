## ADDED Requirements

### Requirement: Approve with a link or QR code
A registration SHALL show its request as a QR code and an approve link. Opening that link on an approved device SHALL fill in Approve a registration, say whom the request is from, and clear the address. Approving SHALL still need the notes unlocked and a tap.

#### Scenario: Scanning the QR code
- **WHEN** an approved device opens a registration's approve link
- **THEN** the request SHALL be filled in, with its name and owner shown, and nothing SHALL be approved until the user taps Approve the device

### Requirement: The authenticator code off for new approvals
A new approval SHALL default to not needing the authenticator code, and approvals made before SHALL keep their setting.

#### Scenario: A new device
- **WHEN** a device is approved with the default settings
- **THEN** its way in SHALL not ask for the authenticator code
