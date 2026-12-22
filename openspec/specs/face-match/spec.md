# face-match Specification

## Purpose

Matching the 3D person's face to a photo, on the phone only: face points found, the face shape and colours fitted, and a checker that says how close the match is. The photo is never uploaded or kept.

## Requirements

### Requirement: Match a face from a photo, on the device
The system SHALL find face landmarks in a chosen photo on the device, fit the person's face shape to them, sample skin, hair and eye colours, and SHALL never upload, store or log the photo.

#### Scenario: A front-facing photo
- **WHEN** the user chooses a front-facing photo of one face
- **THEN** the face shape and colours are fitted and the photo is dropped

#### Scenario: No face or a turned face
- **WHEN** the photo has no face, several faces, or a face turned over 20 degrees
- **THEN** it is refused with a hint and nothing changes

### Requirement: Match checker
The system SHALL show how well the face matches: normalised landmark errors before and after the fit, per region, the landmarks over the photo, and a verdict (Good under 4%, Fair 4 to 7%, Poor otherwise).

#### Scenario: Verdict
- **WHEN** a face rendered from known face weights is matched
- **THEN** the verdict is Good and the error after the fit is under 1%

### Requirement: Face texture from the photo
The system SHALL warp the photo's face onto the person's face texture, triangle by triangle over the face landmarks, feathered at its edge and colour-matched to the skin, keeping the model's eyes and mouth interior.

#### Scenario: Matched face
- **WHEN** a front-facing photo of one face is matched and the user uses it
- **THEN** the 3D face shows the photo's face and the checker reports its pixel likeness

### Requirement: Face texture kept encrypted on the device
The system SHALL keep the face texture only on the device, AES-GCM encrypted under the device's non-extractable key, and SHALL never sync, export, back up or upload it.

#### Scenario: Stored
- **WHEN** the face texture is saved
- **THEN** IndexedDB holds only ciphertext, and "Delete face" removes it

### Requirement: Hairstyle match
The system SHALL segment the hair on the device and choose the nearest hairstyle and the hair colour, which the user can change.

#### Scenario: Long hair
- **WHEN** the hair reaches well below the chin
- **THEN** a long style is chosen

### Requirement: 1:1 face shape
The system SHALL warp the matched face so that each of the 468 face points lands on the photo's point in the front view, and SHALL bake the photo on that shape.

#### Scenario: Rendered test face
- **WHEN** a face rendered from the avatar is matched
- **THEN** the worst face-point error is under 0.1 mm

### Requirement: Face geometry check
The system SHALL check the warped face (landmark error, flipped triangles, outline crossing, smoothness, unchanged neck) and show each result.

#### Scenario: Sound face
- **WHEN** the test face is matched
- **THEN** every face geometry check passes

### Requirement: A closer profile from a free server, only by consent
The app SHALL send a face photo to the free public server only after the person taps the option and confirms a warning each time, and SHALL use the server's 3D head to give the 1:1 face shape its depth.

#### Scenario: Not confirmed
- **WHEN** the person taps the option and does not confirm
- **THEN** nothing SHALL be sent

#### Scenario: Confirmed
- **WHEN** the person confirms
- **THEN** the photo SHALL go re-encoded, without metadata, and the face geometry check SHALL include the profile

#### Scenario: The server cannot help
- **WHEN** the server's allowance is used up, it is busy or unreachable
- **THEN** the app SHALL say so and keep the match made on the phone
