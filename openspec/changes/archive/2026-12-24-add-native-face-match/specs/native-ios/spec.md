## ADDED Requirements

### Requirement: Native face match equal to the web
The native app SHALL match a face from a photo with the web app's method and give the web's result for the same photo:
- the same 478 face points (the web's model), within 1% of the eye distance on average;
- the same body shaped to the measurements;
- the same fit of the 30 face changes and checker numbers;
- the same colours and hairstyle;
- the same 1:1 warp and face geometry checks.

#### Scenario: The same points give the same answer
- **WHEN** the native app is given the web's face points for a photo
- **THEN** its face weights SHALL equal the web's to 1e-9, its 1:1 offsets to 1e-6 m, and every face geometry check SHALL give the web's result

#### Scenario: The same photo gives the same points
- **WHEN** the native app finds the face points on the web's rendered test face
- **THEN** they SHALL be within 1% of the eye distance of the web's, on average

#### Scenario: 1:1 on a rendered face
- **WHEN** a face rendered from the avatar is matched on the iPhone
- **THEN** the match SHALL be Good, every face point SHALL land where the photo has it (worst under 0.1 mm), all five face geometry checks SHALL pass, and the pixel likeness SHALL be at least 60%

#### Scenario: A photo that cannot be matched
- **WHEN** the photo has no face, more than one face, or a face turned or tilted more than 20°
- **THEN** the app SHALL say so with the web's message and match nothing

### Requirement: The 3D person in the native app
The native app SHALL show a 3D person shaped to the measurements. Its controls:
- turn and zoom;
- Front, Side, Back and Face views;
- Customize: body, hairstyle, and the colours of skin, hair and eyes, with alpha.

It SHALL work in portrait and landscape.

#### Scenario: Customize
- **WHEN** the body, hairstyle or a colour is changed
- **THEN** the person SHALL show it, and the profile SHALL keep it

#### Scenario: Use this face
- **WHEN** a match is used
- **THEN** the person SHALL take the matched face shape (1:1), hairstyle and colours
- **AND** SHALL wear the face from the photo if "Wear my face from the photo" is on
- **AND** a Poor match SHALL NOT be usable

### Requirement: A native face photo stays on the iPhone
The native app SHALL read a face photo on the iPhone only. It SHALL never upload, store, cache or log it, and SHALL let it go when Match my face closes. It SHALL keep:
- the fitted numbers in the profile;
- if the user chooses, the face texture and the 1:1 offsets, encrypted (AES-GCM) under a key only this iPhone can derive, excluded from backups, never synced or exported;
- Delete face SHALL remove both.

#### Scenario: Kept encrypted
- **WHEN** a face is used with "Wear my face from the photo" on
- **THEN** the stored texture and offsets SHALL be encrypted, with no image readable in the app's files

#### Scenario: Delete face
- **WHEN** Delete face is tapped
- **THEN** the stored texture and offsets SHALL be removed and the model's face SHALL be back

#### Scenario: Tests use rendered faces
- **WHEN** the face match is tested
- **THEN** the test faces SHALL be rendered from the avatar, and no face image SHALL be committed
