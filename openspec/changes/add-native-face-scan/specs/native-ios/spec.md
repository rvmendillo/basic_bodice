## ADDED Requirements

### Requirement: A sharper face from a photo
The native app SHALL bake the face from the photo at up to 2048 pixels into a 2048 × 2048 face texture. The fit and the 1:1 warp SHALL still be made from the web's 720-pixel copy.

#### Scenario: More detail than the web's copy
- **WHEN** a face is baked from a detailed photo
- **THEN** the 2048 texture SHALL keep more of the photo's detail than a 720-pixel bake, and the face weights and 1:1 offsets SHALL be the same as from the 720-pixel copy

### Requirement: Face sliders
The native app SHALL let the user set each of the 30 face changes from −1 to 1 in Customize, grouped by part of the face, with Reset, and SHALL keep them with the look.

#### Scenario: A slider moved
- **WHEN** a face slider is moved
- **THEN** the person SHALL change at once and the profile SHALL keep the new value

### Requirement: A TrueDepth face scan
On an iPhone with a Face ID camera, the native app SHALL offer a face scan. The scan SHALL keep a front view and two side views with the measured face mesh. It SHALL place every face point at its measured depth in the 1:1 warp and bake the face texture from the three views, with the light evened out.

#### Scenario: A scan matched 1:1 with its profile
- **WHEN** a scan of a front-facing person completes
- **THEN** the face geometry check SHALL include the profile on the measured face, and every face point SHALL land where the front view has it

#### Scenario: Frames stay on the iPhone
- **WHEN** a scan runs or ends
- **THEN** its camera frames SHALL be held in memory only and dropped when it ends, and nothing SHALL be uploaded
