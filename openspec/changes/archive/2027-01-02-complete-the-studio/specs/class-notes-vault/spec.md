## ADDED Requirements

### Requirement: Approved devices at a glance
Class notes SHALL have two parts, Notes and Approved devices, and SHALL open at the one that was asked for. Approved devices SHALL show a row for each device with its name, whose it is, how it opens the notes and its Studio role, without scrolling sideways. A tap on a row SHALL open the device's own page, with its name and owner, and its actions in three groups: Way in, Studio role and safety code, and Remove.

#### Scenario: On a phone
- **WHEN** the page is opened on a phone held upright
- **THEN** every row and every action is fully visible

#### Scenario: A long name
- **WHEN** a device is called "Mia's iPad in the cutting room"
- **THEN** its page shows the whole name, also in the field where it can be changed

### Requirement: Add a device in order
To add a device, scanning its request's QR code SHALL be offered before pasting its text. Approve SHALL be offered only once there is a request, with whose it is and its safety code.

#### Scenario: A request scanned
- **WHEN** the owner scans the QR code of a new device
- **THEN** the device's name and its safety code are shown, and then Approve
