## ADDED Requirements

### Requirement: A denser head from the scan
The native app SHALL, for a face matched from a TrueDepth scan, split each head triangle in four and move the face's front onto the scanned surface within 4 mm, fading at the scan's edge, and SHALL keep that surface with the face so it follows later measurements.

#### Scenario: The scan's detail on the head
- **WHEN** a scanned face is worn
- **THEN** front-facing head vertices over the scan SHALL take its depth, and vertices outside it SHALL stay where they were

### Requirement: Skin lit as skin
The native app SHALL light the skin with its own material, which lets some light come back out of the skin, and SHALL keep the plain lighting for the pixel check.

#### Scenario: Light past the shadow line
- **WHEN** the skin is drawn by the CPU render
- **THEN** light SHALL reach past the shadow line, red further than blue

### Requirement: Hair and eyes from the photo
The native app SHALL colour the matched hairstyle's texture and the irises from the photo, keep the textures' own strands and cut-outs, and wear the hair texture only with the hairstyle it was made for.

#### Scenario: Photo hair on its hairstyle
- **WHEN** a matched face is worn with the hairstyle the match chose
- **THEN** the hair SHALL show the photo's hair colours, and another hairstyle SHALL show its own texture tinted as before

### Requirement: Kept and deleted with the face
The native app SHALL seal the hair and eye textures and the scanned surface on the phone with the face, SHALL remove them with Delete face, and SHALL still load a face kept without them.

#### Scenario: Delete face
- **WHEN** the user deletes their face
- **THEN** the face, its 1:1 shape and its extras SHALL all be removed

### Requirement: Expressions
The native app SHALL let the user show the person with an expression (Neutral, Smile, Surprised, Frown) made from the avatar's face changes, added on top of the face's own within −1 to 1, without changing the kept look.

#### Scenario: A smile shown
- **WHEN** the user picks Smile
- **THEN** the person SHALL be shown smiling, and the look's own face values SHALL be unchanged
