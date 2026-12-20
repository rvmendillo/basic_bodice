# Feature Specification: A realistic, customizable person, face matched from a photo

**Feature Branch**: `claude/elegant-hypatia-p824w3` (the repository's default branch)
**Created**: 2026-12-20
**Status**: Ready
**Input**: "use real human body with real actual face and hair so its not creepy" · "make it customizable like sims, also show color picker with srgba option" · "upload a face picture and match it to the available face resources and have a checker if it matches correctly" · "allow both male and female"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the garment on a real-looking person (Priority: P1)
The 3D view shows a person with a textured skin, eyes, brows, lashes and hair, female or male, shaped to the profile's measurements, wearing the draped pattern.

**Why this priority**: the plain body looked creepy; this is the core of the request.

**Independent Test**: open View in 3D; the canvas shows skin texture, hair and eyes (pixel checks), and the garment.

**Acceptance Scenarios**:
1. **Given** a Size 8 profile, **When** View in 3D opens, **Then** a textured female body with hair is shown wearing the bodice.
2. **Given** the body is set to male, **When** the view redraws, **Then** a male body shaped to the measurements is shown.

### User Story 2 - Customize like Sims (Priority: P2)
Choose the body, a hairstyle, and hair, skin, eye and fabric colours with an sRGB + alpha colour picker. Choices are kept per profile.

**Independent Test**: pick a hairstyle and a hair colour by hex `#RRGGBBAA`; reload; the same look returns.

**Acceptance Scenarios**:
1. **Given** the Customize panel, **When** a hairstyle is tapped, **Then** that hair is loaded and shown.
2. **Given** the colour picker, **When** `#3d5a8080` is typed for the fabric, **Then** the fabric is blue and half transparent.
3. **Given** a keyboard user, **When** the picker's sliders are focused and arrow keys pressed, **Then** the colour changes and is announced.

### User Story 3 - Match my face from a photo, with a checker (Priority: P3)
Choose a photo; the face shape is fitted on the phone; a checker shows how well it matches.

**Independent Test**: a face rendered from the avatar with known face weights is matched with a Good verdict and the weights recovered.

**Acceptance Scenarios**:
1. **Given** a front-facing photo, **When** Match my face runs, **Then** the face changes, the pickers are prefilled, and the checker shows before and after errors, per region, and a verdict.
2. **Given** a photo with no face or a turned face, **When** it is chosen, **Then** it is refused with a hint and nothing changes.
3. **Given** any match, **When** it ends, **Then** the photo is in no storage, cache or log.

### Edge Cases
- No face, several faces, a face turned or tilted over 20°: refused with a hint.
- A very small or dark photo: Poor verdict with "more light" or "closer" hints.
- Offline before the face model was stored: says to connect once (or use Download everything).
- A device without WebGL: the 3D view says it cannot draw, as today.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The 3D person MUST have skin texture, eyes, eyebrows, eyelashes and hair from CC0 assets, female and male.
- **FR-002**: Attachments (hair, brows, lashes, eyes) MUST follow the body and face shape changes.
- **FR-003**: Users MUST be able to choose body, hairstyle (or none) and hair, skin, eye and fabric colours; choices MUST persist per profile.
- **FR-004**: The colour picker MUST accept sRGB with alpha by square and sliders, `#RRGGBBAA` and `rgba()`, and be keyboard and screen-reader usable.
- **FR-005**: Match my face MUST find face landmarks on the device, fit the face weights, and sample skin, hair and eye colours.
- **FR-006**: The checker MUST show normalised errors before and after, per region, the landmarks on the photo, and a verdict (Good under 4%, Fair 4–7%, Poor otherwise).
- **FR-007**: The photo MUST NOT be uploaded, stored, cached or logged; it MUST be dropped after the match (constitution VI).
- **FR-008**: The person, textures, hairstyles and face model MUST load only when needed, and MUST be storable for offline use.

### Key Entities
- **Look** (`prefs.look`): body, hair style, colours (hair, skin, eyes, fabric as `#RRGGBBAA`), face weights.
- **Avatar asset**: bodies, UVs, targets (measurements and face), attachments, landmark map.
- **Match report**: errors before and after, per region, verdict, hints.

## Success Criteria *(mandatory)*

### Measurable Outcomes
- **SC-001**: The 3D view with the textured person is ready within 8 s on the emulated, 4x slower iPhone.
- **SC-002**: A face rendered from known weights is matched with a normalised error under 1% and a Good verdict.
- **SC-003**: The person and its textures add under 1.5 MB gzipped, loaded only with the 3D view.
- **SC-004**: axe reports no violations on the 3D sheet, Customize and the checker, in portrait and landscape.

## Assumptions
- MakeHuman system assets are CC0; Anny is Apache-2.0; MediaPipe Face Landmarker is Apache-2.0.
- The face resources are Anny's face shape changes; an exact likeness is not promised, the checker says how close.
