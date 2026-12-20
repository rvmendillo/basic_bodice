## ADDED Requirements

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
