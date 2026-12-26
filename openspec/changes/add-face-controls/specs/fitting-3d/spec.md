## ADDED Requirements

### Requirement: Face controls from Blender
The 3D person SHALL have the 52 ARKit face shapes made in Blender. The web and native apps SHALL offer the same expressions and a slider for each shape, and the web app SHALL keep the sliders with the profile.

#### Scenario: An expression
- **WHEN** the user picks Smile
- **THEN** the smile shapes SHALL be applied at the expression's weights in both apps

#### Scenario: Reset
- **WHEN** the user taps Reset the face
- **THEN** every shape SHALL go back to 0

### Requirement: Copy my face live
The apps SHALL copy the user's face live: the web app from the front camera read on the device by MediaPipe, and the native app from ARKit face tracking. No frame SHALL be kept, drawn or sent, and the camera SHALL stop when the user turns the copying off.

#### Scenario: Turning it off
- **WHEN** the user taps Copy my face live again
- **THEN** the camera SHALL stop
