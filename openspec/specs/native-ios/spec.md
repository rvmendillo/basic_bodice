# native-ios Specification

## Purpose

The native iOS app: drafting equal to the web engine, and the class notes opened with the app's own Face ID key, approved on the web like any device.

## Requirements

### Requirement: The native app joins as its own device
The native app SHALL make its own key, used only with Face ID, and SHALL ask to join with a registration request in the web app's format. An approved device SHALL approve it like any other device.

#### Scenario: Register and approve
- **WHEN** the native app's request code is approved on an approved device and published
- **THEN** the native app SHALL open the class notes with Face ID

### Requirement: Native notes stay private
The native app SHALL keep only the encrypted files on the iPhone, and SHALL keep the key to the notes in memory only, dropped when the app leaves the foreground.

#### Scenario: Approval removed
- **WHEN** the native app's entry is removed on the web and the app refreshes
- **THEN** the app SHALL say it is no longer approved and show no notes

### Requirement: Native styles equal to the web
The native app SHALL draft every style of the web app with the same pieces, steps and allowances, to 1e-9".

#### Scenario: A style at a size
- **WHEN** a style is drafted at sizes 8 and 16, with or without seam allowance
- **THEN** its pieces, steps and allowances SHALL equal the web engine's golden files

### Requirement: A style's own measurements are kept
The native app SHALL keep a style's own measurements with the profile, and older profiles without them SHALL still open.

#### Scenario: An older profile
- **WHEN** a profile saved before the styles opens
- **THEN** it SHALL open with the defaults of each style's own measurements

### Requirement: Styles in the native app
The native app SHALL let the user choose any style in Measure › Style, show its own measurements, its steps after the block's and its pieces on Pattern, and export them as PDF, PNG and DXF-AAMA, in portrait and landscape.

#### Scenario: Choosing a style
- **WHEN** a style is chosen in Measure › Style
- **THEN** Steps, Pattern and Export SHALL show and export that style's pieces

#### Scenario: Outlines and DXF equal the web
- **WHEN** a style is drafted with seam allowance
- **THEN** its sewing and cutting outlines, and its DXF for one style of each family, SHALL equal the web engine's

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
