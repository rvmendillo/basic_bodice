## ADDED Requirements

### Requirement: The token works across the app
Once a person has unlocked the app, publishing, the Studio's sync and the Studio render SHALL find the GitHub token (the person's own, else the shared one) without the class notes being opened. The shared token SHALL be kept only in the users file, encrypted; its key SHALL be held in memory only, until the app locks.

#### Scenario: The notes were not opened
- **WHEN** a person unlocks the app with a way in that opens the class notes, and opens the Studio
- **THEN** Sync now SHALL work without opening the notes first

#### Scenario: A way in that cannot open them
- **WHEN** the shared token cannot be opened yet on this device
- **THEN** the message SHALL say to open the class notes once, and SHALL NOT ask for a token that is already shared

### Requirement: Scan a registration's code
On an approved device, Approve a registration SHALL scan a request's QR code with the camera, or read it from a chosen photo, and SHALL then do what the approve link does. Nothing SHALL be approved without the tap.

#### Scenario: Scanned
- **WHEN** a request's code is held in front of the camera
- **THEN** the camera SHALL stop, and the request SHALL be filled in with its name, owner and safety code

#### Scenario: No camera
- **WHEN** the camera is refused or missing
- **THEN** the page SHALL say so, and offer to choose a photo of the code

#### Scenario: Another code
- **WHEN** a QR code that is not a request is scanned
- **THEN** the page SHALL say that it is not a registration request, and nothing SHALL be filled in

## MODIFIED Requirements

### Requirement: Approve with a link or QR code
A registration SHALL show its request as a QR code, large enough for a phone's camera to read, and as an approve link, on the lock screen and in Approved devices, also without internet. Opening the link on an approved device SHALL fill in Approve a registration, say whom the request is from with its 6-digit safety code, and clear the address. Approving SHALL still need the notes unlocked and a tap.

#### Scenario: Scanning the QR code
- **WHEN** an approved device opens a registration's approve link
- **THEN** the request SHALL be filled in, with its name, owner and safety code shown, and nothing SHALL be approved until the user taps Approve the device
