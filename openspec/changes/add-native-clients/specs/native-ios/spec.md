## ADDED Requirements

### Requirement: Clients in the native app
The native app SHALL keep any number of clients on the iPhone, each with their own name, measurements, style, options, look, matched face, next fitting and notes. The next fitting SHALL come first, then the others by name.

#### Scenario: Another client
- **WHEN** a client is chosen
- **THEN** Measure, Draft, 3D and Export SHALL show that client's, and the last client's SHALL be unchanged

#### Scenario: Delete and Undo
- **WHEN** a client is deleted and Undo is tapped before the list is left
- **THEN** the client SHALL be back with everything they had, matched face included

#### Scenario: The last client
- **WHEN** one client is left
- **THEN** the app SHALL NOT offer to delete them

### Requirement: Share links equal to the web's
The native app SHALL make the web app's share link for a client's measurements and SHALL read the web's links. It SHALL show the values first and add them only on Add. A link SHALL NOT carry the fitting, the notes or a face.

#### Scenario: A link from the web
- **WHEN** a link made by the web app is pasted
- **THEN** its measurements, options, style and curves SHALL be shown, and a new client SHALL be added only on Add as a new client

#### Scenario: A damaged link
- **WHEN** a link lacks a measurement or holds one outside 1 to 120 inches
- **THEN** the app SHALL say which, and add nothing

### Requirement: No client is lost
The native app SHALL open an older version's profile as the first client, SHALL NOT write over clients it could not read, and SHALL keep a damaged file aside.

#### Scenario: Updating from 1.4
- **WHEN** the app is updated from a version with one profile
- **THEN** that profile SHALL be the first client, with their matched face

#### Scenario: The iPhone is locked
- **WHEN** the clients are there but cannot be read yet
- **THEN** nothing SHALL be saved over them, and they SHALL show once readable

### Requirement: Advanced settings in the native app
The native app SHALL offer the web's curve settings with the same standard values and limits, the measurement table, and Reset to Size 8 after a confirmation.

#### Scenario: A curve out of its limits
- **WHEN** a curve is typed outside its limits
- **THEN** the app SHALL say the limits and keep the last value

## MODIFIED Requirements

### Requirement: A native face photo stays on the iPhone
The native app SHALL read a face photo on the iPhone only. It SHALL never upload, store, cache or log it, and SHALL let it go when Match my face closes. It SHALL keep:
- the fitted numbers in the client's profile;
- if the user chooses, that client's face texture, 1:1 offsets and matched slider values, encrypted (AES-GCM) under a key only this iPhone can derive, excluded from backups, never synced or exported;
- Delete face SHALL remove all three, and so SHALL deleting the client.

#### Scenario: Kept encrypted
- **WHEN** a face is used with "Wear my face from the photo" on
- **THEN** the stored texture, offsets and values SHALL be encrypted, with no image readable in the app's files

#### Scenario: Delete face
- **WHEN** Delete face is tapped
- **THEN** the stored texture, offsets and values SHALL be removed, no copy of the face SHALL stay in memory, and the model's face SHALL be back

#### Scenario: Another client's face
- **WHEN** another client is chosen
- **THEN** the 3D person SHALL never show the last client's face

#### Scenario: Tests use rendered faces
- **WHEN** the face match is tested
- **THEN** the test faces SHALL be rendered from the avatar, and no face image SHALL be committed
