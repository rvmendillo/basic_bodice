# class-notes-vault Specification

## Purpose
The encrypted class notes and the ways to open them.

## Requirements

### Requirement: Never in plain form
The system SHALL publish the class notes only encrypted (vault v3: AES-256-GCM, a random data key wrapped per way in).

#### Scenario: the published file
- **WHEN** anyone downloads notes.enc.json
- **THEN** it holds no readable text, caption, image or count

### Requirement: Ways in
The system SHALL open the notes with the passphrase, a recovery code (strict mode), an approved device (Face ID through WebAuthn PRF), a security key or an NFC tag, each optionally with a PIN and the authenticator code.

#### Scenario: Face ID with a PIN
- **WHEN** an approved device has a required PIN
- **THEN** Face ID alone is refused and Face ID plus the PIN opens the notes

### Requirement: Changes are published as a file
The system SHALL keep any change to the notes file as a download until it is published; it works on the device until the notes close. A publisher with their own token kept on the device MAY publish the users file from the app instead.

#### Scenario: approval
- **WHEN** a device is approved
- **THEN** Download updated vault appears and the change lasts only once published

#### Scenario: Published at once
- **WHEN** a change is made and the person who is in has a GitHub token kept on this device
- **THEN** the users file SHALL be committed to the source branch and to gh-pages, and nothing SHALL wait afterwards

#### Scenario: Publish now
- **WHEN** publishing fails, or a change waits from before
- **THEN** the change SHALL keep waiting with Publish now and the download

### Requirement: Notes as an ebook
The system SHALL present the unlocked typed notes as a book with a table of contents, one page at a time, where a page that names an app step shows the app's drawing of that step with the new lines animated (still when reduced motion is asked).

#### Scenario: Contents
- **WHEN** the user opens Read as a book and taps Contents
- **THEN** every page is listed by chapter and tapping one opens it

### Requirement: Sealed voiceover
The system SHALL play a spoken reading of each page from audio sealed in the notes file under the same data key, and SHALL read on to the next page when asked; the audio never exists in plain form outside memory. It SHALL try to play without a format pre-check and say the device cannot play the voice only when playing reports an unsupported format.

#### Scenario: Read on
- **WHEN** the voice of a page ends and Read on is on
- **THEN** the next page opens and its voice plays

#### Scenario: unsupported format
- **WHEN** play() rejects with NotSupportedError or the audio element reports a decode or unsupported-source error
- **THEN** the app says "This device can't play the voice (needs iOS 17 or later)."

### Requirement: Device ID binding
The system SHALL show this device's public ID and SHALL let a device approved by request, or an approval without a device ID, be bound to its own device's ID (the key re-wrapped with the device key joined in, the request wrap removed) with its own PIN and options; it SHALL never create an entry that is not bound to a device, and SHALL refuse the binding on any other device without changing the notes.

#### Scenario: options chosen at registration
- **WHEN** a device registers with a PIN and is approved, and then opens the notes with Face ID
- **THEN** its entry becomes bound to its device ID with that PIN, and the change waits to be published

#### Scenario: another device
- **WHEN** another device, even with the same synced passkey, taps Update to this device's ID or changes that entry's PIN
- **THEN** it says "This can only be done on <name>'s device." and the notes file is unchanged

#### Scenario: an older approval
- **WHEN** an approval without a device ID opens on its own device and the user taps Update to this device's ID
- **THEN** the entry carries this device's ID and no other device can open the notes with it

### Requirement: A publisher's own token, kept safe
The system SHALL accept a fine-grained (`github_pat_`) or a classic (`ghp_`) GitHub token, and SHALL warn that a classic one reaches every repository of its owner. A token kept for one person SHALL be encrypted under this device's own key and that person's app lock key. No token SHALL be in plain text in the code, the repository, CI, a backup or an export.

#### Scenario: Another device
- **WHEN** a copy of this device's storage is opened on another device
- **THEN** a token kept for one person SHALL NOT open

#### Scenario: A classic token
- **WHEN** a classic token (ghp_) is pasted
- **THEN** it SHALL be accepted with a warning that it reaches every repository of its owner

### Requirement: No lost update
The system SHALL refuse to publish when the users file on either branch differs from the one the notes were opened from, before anything is written.

#### Scenario: Someone published first
- **WHEN** the users file on GitHub changed since the notes were opened here
- **THEN** nothing SHALL be written, and the message SHALL say to open the notes again and redo the change

### Requirement: A token shared with every approved device
The system SHALL keep a shared token in the users file only as ciphertext under a key derived from the notes' data key. Every device that opens the notes SHALL publish its changes with it, unless its person keeps a token of their own.

#### Scenario: Shared
- **WHEN** a token is kept with Share with every approved device on
- **THEN** the users file SHALL hold it encrypted, and the file SHALL be published

#### Scenario: Stop sharing
- **WHEN** Stop sharing the token is tapped
- **THEN** the token SHALL be taken out of the users file, and the file SHALL be published

### Requirement: Approve with a link or QR code
A registration SHALL show its request as a QR code, large enough for a phone's camera to read, and as an approve link, on the lock screen and in Approved devices, also without internet. Opening the link on an approved device SHALL fill in Approve a registration, say whom the request is from with its 6-digit safety code, and clear the address. Approving SHALL still need the notes unlocked and a tap.

#### Scenario: Scanning the QR code
- **WHEN** an approved device opens a registration's approve link
- **THEN** the request SHALL be filled in, with its name, owner and safety code shown, and nothing SHALL be approved until the user taps Approve the device

### Requirement: The authenticator code off for new approvals
A new approval SHALL default to not needing the authenticator code, and approvals made before SHALL keep their setting.

#### Scenario: A new device
- **WHEN** a device is approved with the default settings
- **THEN** its way in SHALL not ask for the authenticator code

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
