# fitting-3d Specification

## Purpose

A quick 3D look at the drafted pattern: a body shaped to the profile's measurements with the bodice or the skirt sewn and draped on it, as CLO3D and Style3D do, in small, on the phone.

## Requirements

### Requirement: 3D fitting view
The system SHALL show the current block as a garment draped on an avatar shaped by the profile's measurements, with rotate, zoom and front, side and back views, offline after the first load.

#### Scenario: view the bodice
- **WHEN** the user opens the 3D tab
- **THEN** the avatar and the draped bodice show and can be rotated

### Requirement: Drape from the flat pieces
The system SHALL drape the garment from the drafted pieces by sewing their seams and simulating cloth against the body, stopping within a few seconds.

#### Scenario: seams close
- **WHEN** the drape finishes
- **THEN** matching seam edges meet and no garment vertex is inside the body

### Requirement: A realistic, customizable person
The system SHALL show the draped garment on a textured person (skin, eyes, eyebrows, eyelashes, hair), female or male, shaped to the measurements, and SHALL let the user choose the body, the hairstyle and the hair, skin, eye and fabric colours with an sRGB + alpha colour picker, kept per profile.

#### Scenario: Customize
- **WHEN** the user picks a hairstyle and types `#3d5a8080` for the fabric
- **THEN** that hair is shown and the fabric is blue and half transparent, and the same look returns after a reload

### Requirement: Every style drapes in 3D
The 3D view SHALL drape the chosen style's own pieces, sewn by their edge kinds.

#### Scenario: Style chosen
- **WHEN** any style is chosen and the 3D view opens
- **THEN** that style's pieces SHALL be draped on the body with closed seams and no part inside the body

#### Scenario: Cannot drape
- **WHEN** draping a style fails
- **THEN** the view SHALL show a clear message and no broken mesh

### Requirement: The first 3D view comes quickly
The system SHALL load what the 3D view needs side by side, and SHALL download the person's body once. It SHALL prepare the face's expression shapes only when an expression is first used. On an emulated iPhone 13 with the CPU slowed 4 times and 9 Mbit/s, the first view SHALL be drawn within 8 seconds.

#### Scenario: The first view
- **WHEN** the 3D view is opened for the first time
- **THEN** the body's file is asked for once, and the draping begins while three.js still loads

#### Scenario: An expression
- **WHEN** the user picks Smile, moves a face slider or opens Photo with a kept expression
- **THEN** the face moves, and a face that never had an expression has no shapes prepared

#### Scenario: A part does not load
- **WHEN** three.js, a file of the person or the worker does not load
- **THEN** the view says why in words, and opening it again tries everything again

### Requirement: Nobody is shown without a base garment
The 3D view SHALL show every person in a plain base garment under what is draped, and SHALL draw no skin under it. A child's SHALL cover the trunk from the neck to the middle of the thigh. An adult's SHALL cover at least the chest of a woman and everyone's hips. Whoever is not known SHALL wear the child's.

#### Scenario: A children's skirt
- **WHEN** a Kids style is shown in 3D, on a girl or a boy of any size
- **THEN** the child wears a closed top and shorts under it, and no skin is drawn there

#### Scenario: Only a skirt or only a bodice
- **WHEN** an adult wears only a skirt, or only a bodice
- **THEN** the rest of the trunk is covered by the base garment, whatever the measurements and the face

#### Scenario: A low neckline
- **WHEN** a woman wears a bodice with a low neckline or a bustier
- **THEN** the base garment ends above the bust, without straps
