## ADDED Requirements

### Requirement: Back to the matched face
With a matched face worn, the native app SHALL offer Back to my matched face, which SHALL put back the slider values the match gave. It SHALL keep those values encrypted with the face.

#### Scenario: Back after a slider
- **WHEN** a slider is moved with a matched face worn, and Back to my matched face is tapped
- **THEN** every slider SHALL have its matched value

#### Scenario: A drag that ends without word
- **WHEN** iOS ends a slider's drag without telling the app
- **THEN** the person SHALL still take the slider's value once it rests

#### Scenario: A face from an older version
- **WHEN** a face kept by native 1.4.0 or older is worn
- **THEN** it SHALL open, and the button SHALL be Reset the face, which SHALL put every slider to zero

### Requirement: A scan's views show only what they see
The native app SHALL take a texel's colour only from a view that sees that place, and SHALL land each view's face points where the avatar has them.

#### Scenario: Behind the nose
- **WHEN** a side view hides the far cheek behind the nose
- **THEN** the far cheek SHALL take no colour from that view

#### Scenario: Seen in perspective
- **WHEN** the side views line up within 1 cm on average
- **THEN** they SHALL be used, each moved so its own face points match

#### Scenario: Not lined up
- **WHEN** the side views are further off
- **THEN** the front view alone SHALL be used, and the report SHALL say so

### Requirement: A chosen photo is always answered
The native app SHALL let the user choose or take the photo on the Match my face sheet itself, and SHALL answer every photo there: with the match, or with why there is none.

#### Scenario: Another photo
- **WHEN** a second photo is chosen on the same sheet
- **THEN** it SHALL be matched in place of the first

#### Scenario: A photo that cannot be opened
- **WHEN** the photo does not load, for example from iCloud with no internet
- **THEN** the sheet SHALL say so, and another photo can be chosen

## MODIFIED Requirements

### Requirement: A native face photo stays on the iPhone
The native app SHALL read a face photo on the iPhone only. It SHALL never upload, store, cache or log it, and SHALL let it go when Match my face closes. It SHALL keep:
- the fitted numbers in the profile;
- if the user chooses, the face texture, the 1:1 offsets and the matched slider values, encrypted (AES-GCM) under a key only this iPhone can derive, excluded from backups, never synced or exported;
- Delete face SHALL remove all three.

#### Scenario: Kept encrypted
- **WHEN** a face is used with "Wear my face from the photo" on
- **THEN** the stored texture, offsets and values SHALL be encrypted, with no image readable in the app's files

#### Scenario: Delete face
- **WHEN** Delete face is tapped
- **THEN** the stored texture, offsets and values SHALL be removed, no copy of the face SHALL stay in memory, and the model's face SHALL be back

#### Scenario: Tests use rendered faces
- **WHEN** the face match is tested
- **THEN** the test faces SHALL be rendered from the avatar, and no face image SHALL be committed
